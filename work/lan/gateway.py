"""Restricted HTTPS LAN test gateway. Not an internet/production deployment.

Only serves a compiled client and /api/data. The existing backend MUST remain
loopback-only. Client-provided identity headers are never forwarded.
"""
import argparse
from contextlib import contextmanager
import hashlib
import hmac
import html
import http.client
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import mimetypes
from pathlib import Path
import secrets
import sqlite3
import ssl
import threading
import time
from urllib.parse import parse_qs, urlsplit

COOKIE = '__Host-c2clab_session'
ITERATIONS = 600000


def token_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), ITERATIONS).hex()


class Auth:
    def __init__(self, path):
        self.path = path

    @contextmanager
    def connect(self):
        db = sqlite3.connect('file:' + str(self.path) + '?mode=rw', uri=True, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def member(self, db, email):
        return db.execute('SELECT * FROM work_members WHERE lower(email)=? AND active=1', (email,)).fetchone()

    def invite(self, email):
        with self.connect() as db:
            m = self.member(db, email)
            if not m:
                raise ValueError('测试人员不存在或已停用')
            token = secrets.token_urlsafe(32)
            db.execute('DELETE FROM lan_invites WHERE member_id=?', (m['id'],))
            db.execute('INSERT INTO lan_invites VALUES(?,?,?,?)', (token_hash(token), m['id'], email, int(time.time()) + 86400))
            return token

    def activate(self, token, password):
        if not 12 <= len(password) <= 128 or not 20 <= len(token) <= 128:
            return False
        salt = secrets.token_hex(16)
        digest = password_hash(password, salt)
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            invite = db.execute('SELECT * FROM lan_invites WHERE hash=? AND expires>?', (token_hash(token), int(time.time()))).fetchone()
            if not invite:
                return False
            m = self.member(db, invite['email'])
            if not m or m['id'] != invite['member_id']:
                return False
            db.execute('INSERT OR REPLACE INTO lan_accounts VALUES(?,?,?)', (m['id'], salt, digest))
            db.execute('DELETE FROM lan_invites WHERE member_id=?', (m['id'],))
            db.execute('DELETE FROM lan_sessions WHERE member_id=?', (m['id'],))
            return True

    def login(self, email, password):
        if len(password) > 128:
            return None
        with self.connect() as db:
            m = self.member(db, email)
            a = db.execute('SELECT * FROM lan_accounts WHERE member_id=?', (m['id'],)).fetchone() if m else None
            salt = a['salt'] if a else '00' * 16
            digest = password_hash(password, salt)
            if not a or not hmac.compare_digest(a['digest'], digest):
                return None
            # Recheck under a write transaction to avoid racing account revocation.
            db.execute('BEGIN IMMEDIATE')
            current = self.member(db, email)
            latest = db.execute('SELECT * FROM lan_accounts WHERE member_id=?', (m['id'],)).fetchone()
            if not current or current['id'] != m['id'] or not latest or latest['digest'] != a['digest']:
                return None
            token = secrets.token_urlsafe(32)
            db.execute('DELETE FROM lan_sessions WHERE expires<=?', (int(time.time()),))
            db.execute('INSERT INTO lan_sessions VALUES(?,?,?)', (token_hash(token), m['id'], int(time.time()) + 28800))
            return token

    def session(self, token):
        if not token or len(token) > 128:
            return None
        with self.connect() as db:
            m = db.execute('SELECT m.* FROM lan_sessions s JOIN work_members m ON m.id=s.member_id WHERE s.hash=? AND s.expires>? AND m.active=1', (token_hash(token), int(time.time()))).fetchone()
            return m

    def logout(self, token):
        with self.connect() as db:
            db.execute('DELETE FROM lan_sessions WHERE hash=?', (token_hash(token),))


class LimitedServer(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, *args, **kwargs):
        self.slots = threading.BoundedSemaphore(12)
        self.rate_lock = threading.Lock()
        self.attempts = {}
        super().__init__(*args, **kwargs)

    def process_request(self, request, address):
        if not self.slots.acquire(blocking=False):
            request.close()
            return
        try:
            super().process_request(request, address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()

    def get_request(self):
        raw, address = super().get_request()
        raw.settimeout(8)
        try:
            return self.tls.wrap_socket(raw, server_side=True), address
        except Exception:
            raw.close()
            raise

    def allowed_attempt(self, ip):
        now = time.time()
        with self.rate_lock:
            self.attempts = {k: [t for t in v if now-t < 900] for k, v in self.attempts.items() if any(now-t < 900 for t in v)}
            if sum(len(v) for v in self.attempts.values()) >= 100:
                return False
            recent = self.attempts.setdefault(ip, [])
            if len(recent) >= 12:
                return False
            recent.append(now)
            return True


class Handler(BaseHTTPRequestHandler):
    server_version = 'C2CLAB'
    sys_version = ''

    def log_message(self, *args):
        pass  # No credentials, invitation URLs, or business data in access logs.

    def send(self, code, body=b'', kind='text/html; charset=utf-8', cookie=None, location=None):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        # no-referrer makes native form POST Origin opaque/null. strict-origin
        # preserves HTTPS form Origin without exposing invitation URL paths/tokens.
        for key, val in [('Content-Type', kind), ('Content-Length', str(len(body))), ('Cache-Control', 'no-store'), ('Referrer-Policy', 'strict-origin'), ('X-Content-Type-Options', 'nosniff'), ('X-Frame-Options', 'DENY'), ('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")]:
            self.send_header(key, val)
        if cookie:
            self.send_header('Set-Cookie', cookie)
        if location:
            self.send_header('Location', location)
        self.end_headers()
        self.wfile.write(body)

    def session_token(self):
        try:
            jar = SimpleCookie(self.headers.get('Cookie', ''))
            return jar[COOKIE].value if COOKIE in jar else ''
        except Exception:
            return ''

    def form(self, activation=False, token='', message=''):
        fields = ('<input type="hidden" name="token" value="' + html.escape(token, quote=True) + '"><label>设置工作台密码（12–128 个字符）<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label>再次输入密码<input type="password" name="confirm" minlength="12" maxlength="128" autocomplete="new-password" required></label>') if activation else '<label>公司邮箱<input type="email" name="email" autocomplete="username" required></label><label>工作台密码<input type="password" name="password" maxlength="128" autocomplete="current-password" required></label>'
        return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>C2CLAB 登录</title><style>body{font:16px system-ui;background:#f4f7f5;color:#173c30}main{max-width:380px;margin:8vh auto;padding:32px;background:white;border-radius:16px}label{display:block;margin:18px 0}input{box-sizing:border-box;width:100%;padding:12px;font:inherit;border:1px solid #b7c9c0;border-radius:6px}button{padding:12px;width:100%;font:inherit;background:#175c46;color:white;border:0;border-radius:6px}p{line-height:1.6}.error{color:#ad301e}</style><main><h1>C2CLAB</h1><p>局域网测试副本 · 不同步正式数据</p><p class="error">' + html.escape(message) + '</p><form method="post" action="' + ('/activate' if activation else '/login') + '">' + fields + '<button>' + ('激活账号' if activation else '登录') + '</button></form><p>仅限已受邀员工。无需 ChatGPT 账号。<br>忘记密码请联系管理员重新发送激活邮件。</p></main></html>'

    def do_GET(self):
        self.handle_app(False)

    def do_POST(self):
        self.handle_app(True)

    def handle_app(self, post):
        try:
            if self.headers.get_all('Host') != [self.server.host_header]:
                return self.send(403, '入口地址不正确')
            url = urlsplit(self.path)
            if url.scheme or url.netloc:
                return self.send(400, '请求无效')
            path = url.path
            body = b''
            if post:
                if self.headers.get('Origin') != self.server.origin:
                    return self.send(403, '请从工作台页面提交操作')
                if self.headers.get('Transfer-Encoding') or len(self.headers.get_all('Content-Length') or []) != 1:
                    return self.send(400, '请求无效')
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 <= size <= 1048576:
                    return self.send(413, '内容过大')
                body = self.rfile.read(size)
                if len(body) != size:
                    return self.send(400, '请求不完整')
            if path in ['/login', '/activate']:
                activation = path == '/activate'
                if not post:
                    token = parse_qs(url.query).get('token', [''])[0][:128]
                    return self.send(200, self.form(activation, token))
                if not self.server.allowed_attempt(self.client_address[0]):
                    return self.send(429, self.form(message='尝试次数过多，请 15 分钟后重试'))
                fields = parse_qs(body.decode(), max_num_fields=5)
                get = lambda key: fields.get(key, [''])[0]
                if activation:
                    if get('password') == get('confirm') and self.server.auth.activate(get('token'), get('password')):
                        return self.send(200, self.form(message='账号已激活，请登录。'))
                    return self.send(400, self.form(True, get('token')[:128], '激活链接失效或密码不符合要求，请核对或联系管理员。'))
                token = self.server.auth.login(get('email').strip().lower(), get('password'))
                if token:
                    return self.send(303, cookie=f'{COOKIE}={token}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800', location='/')
                return self.send(401, self.form(message='邮箱、密码不正确，或账号尚未激活／已停用。'))
            token = self.session_token()
            if path == '/logout' and post:
                self.server.auth.logout(token)
                return self.send(303, cookie=f'{COOKIE}=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0', location='/login')
            m = self.server.auth.session(token)
            if not m:
                if path == '/api/data':
                    return self.send(401, '{"message":"请重新登录"}', 'application/json')
                return self.send(303, location='/login')
            if path == '/api/data' and not url.query:
                connection = http.client.HTTPConnection('127.0.0.1', 4176, timeout=20)
                try:
                    connection.request('POST' if post else 'GET', '/api/data', body if post else None, {'Content-Type': 'application/json', 'x-c2clab-test-member': str(m['id'])})
                    response = connection.getresponse()
                    raw = response.read(4 * 1024 * 1024 + 1)
                    if len(raw) > 4 * 1024 * 1024:
                        raise ValueError('response too large')
                    data = json.loads(raw)
                    data.pop('testMembers', None)
                    return self.send(response.status, json.dumps(data, ensure_ascii=False), 'application/json; charset=utf-8')
                finally:
                    connection.close()
            if post:
                return self.send(404, '未找到')
            asset = self.server.assets.get(path)
            if not asset:
                return self.send(404, '未找到')
            return self.send(200, asset.read_bytes(), mimetypes.guess_type(str(asset))[0] or 'application/octet-stream')
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            self.send(503, '测试服务暂不可用，请联系管理员。')


def make_server(host, port, db, cert, key):
    address = ipaddress.ip_address(host)
    if address.version != 4 or not (address.is_private or address.is_loopback) or address.is_unspecified:
        raise ValueError('只允许明确的 IPv4 局域网或回环地址')
    app = Path(__file__).resolve().parents[1]
    root = app / 'dist-lan'
    if not (root / 'index.html').is_file():
        raise ValueError('请先构建测试入口')
    server = LimitedServer((host, port), Handler)
    server.auth = Auth(db)
    server.host_header = f'{host}:{server.server_port}'
    server.origin = 'https://' + server.host_header
    server.assets = {'/' + p.relative_to(root).as_posix(): p for p in root.rglob('*') if p.is_file() and p.suffix in {'.html', '.js', '.css', '.png', '.jpg', '.svg', '.ico', '.woff2'}}
    server.assets['/'] = root / 'index.html'
    server.tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    server.tls.minimum_version = ssl.TLSVersion.TLSv1_2
    server.tls.load_cert_chain(cert, key)
    return server


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8443)
    parser.add_argument('--db', type=Path, required=True)
    parser.add_argument('--cert', required=True)
    parser.add_argument('--key', required=True)
    args = parser.parse_args()
    server = make_server(args.host, args.port, args.db, args.cert, args.key)
    print('C2CLAB 测试入口：' + server.origin, flush=True)
    print('仅用于可信局域网测试。电脑需保持开启；请勿映射到公网。', flush=True)
    server.serve_forever()
