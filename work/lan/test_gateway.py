"""Disposable database only. No real invitation emails or real passwords."""
import http.client
import json
from pathlib import Path
import sqlite3
import ssl
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.parse import urlencode
from gateway import Auth, COOKIE, make_server

APP = Path(__file__).resolve().parents[1]
CERT = APP.parent/'outputs'/'.c2clab-lan-private'

class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name)/'test.sqlite'
        with sqlite3.connect(self.db) as db:
            db.executescript("CREATE TABLE work_members(id INTEGER PRIMARY KEY,email TEXT,name TEXT,role TEXT,active INTEGER); INSERT INTO work_members VALUES(2,'cindy@ohcolours.com','Cindy','admin',1),(4,'gua@ohcolours.com','瓜','employee',1);")
            db.executescript((APP/'local-workflow-migrations/0003_complex_kinsey_walden.sql').read_text())
            db.executescript((APP/'lan/auth-triggers.sql').read_text())
        self.auth = Auth(self.db)

    def tearDown(self):
        self.temp.cleanup()

    def test_activation_login_revocation(self):
        token = self.auth.invite('gua@ohcolours.com')
        self.assertFalse(self.auth.activate(token, 'short'))
        self.assertTrue(self.auth.activate(token, 'Fake-Test-Password-2026'))
        self.assertFalse(self.auth.activate(token, 'Fake-Test-Password-2026'))
        self.assertIsNone(self.auth.login('gua@ohcolours.com', 'wrong'))
        session = self.auth.login('gua@ohcolours.com', 'Fake-Test-Password-2026')
        self.assertEqual(self.auth.session(session)['id'], 4)
        with sqlite3.connect(self.db) as db:
            db.execute('UPDATE work_members SET active=0 WHERE id=4')
            db.execute('UPDATE work_members SET active=1 WHERE id=4')
        self.assertIsNone(self.auth.session(session))
        session = self.auth.login('gua@ohcolours.com', 'Fake-Test-Password-2026')
        self.auth.logout(session)
        self.assertIsNone(self.auth.session(session))
        with sqlite3.connect(self.db) as db:
            db.execute("UPDATE work_members SET email='new@example.com' WHERE id=4")
            self.assertEqual(db.execute('SELECT COUNT(*) FROM lan_accounts').fetchone()[0], 0)

    def test_expiry_and_replacement(self):
        old = self.auth.invite('gua@ohcolours.com')
        new = self.auth.invite('gua@ohcolours.com')
        self.assertFalse(self.auth.activate(old, 'Fake-Test-Password-2026'))
        with sqlite3.connect(self.db) as db:
            db.execute('UPDATE lan_invites SET expires=0')
        self.assertFalse(self.auth.activate(new, 'Fake-Test-Password-2026'))
        with self.assertRaises(ValueError):
            self.auth.invite('unknown@example.com')

    def test_https_boundary(self):
        self.auth.activate(self.auth.invite('gua@ohcolours.com'), 'Fake-Test-Password-2026')
        server = make_server('127.0.0.1', 0, self.db, str(CERT/'server.crt'), str(CERT/'server.key'))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        context = ssl.create_default_context(cafile=str(CERT/'ca.crt'))
        def request(path, method='GET', body=None, headers=None):
            client = http.client.HTTPSConnection('127.0.0.1', server.server_port, context=context, timeout=5)
            client.request(method, path, body=body, headers=headers or {})
            response = client.getresponse()
            result = response.status, dict(response.getheaders()), response.read()
            client.close()
            return result
        try:
            code, page_headers, _ = request('/login')
            self.assertEqual(code, 200)
            self.assertEqual(page_headers['Referrer-Policy'], 'strict-origin')
            self.assertEqual(request('/activate?token=fake')[1]['Referrer-Policy'], 'strict-origin')
            self.assertEqual(request('/api/data', headers={'x-c2clab-test-member':'2'})[0], 401)
            self.assertEqual(request('/login', headers={'Host':'evil.example'})[0], 403)
            credentials = urlencode({'email':'gua@ohcolours.com','password':'Fake-Test-Password-2026'})
            self.assertEqual(request('/login','POST',credentials)[0], 403)
            self.assertEqual(request('/login','POST',credentials,{'Origin':'null'})[0], 403)
            self.assertEqual(request('/login','POST',credentials,{'Origin':'https://evil.example'})[0], 403)
            status, headers, _ = request('/login','POST',credentials,{'Origin':server.origin})
            self.assertEqual(status, 303)
            cookie = headers['Set-Cookie'].split(';')[0]
            self.assertIn('HttpOnly', headers['Set-Cookie'])
            self.assertIn('Secure', headers['Set-Cookie'])
            self.assertEqual(request('/', headers={'Cookie':cookie})[0], 200)
            self.assertEqual(request('/@fs/etc/passwd', headers={'Cookie':cookie})[0], 404)
            with patch('gateway.http.client.HTTPConnection') as mocked:
                # HTTPSConnection is a separate class, so only backend proxy is mocked.
                response = mocked.return_value.getresponse.return_value
                response.status = 200
                response.read.return_value = b'{"me":{"id":4},"testMembers":[{"id":2}]}'
                code, _, raw = request('/api/data', headers={'Cookie':cookie,'x-c2clab-test-member':'2','oai-authenticated-user-email':'cindy@ohcolours.com'})
                self.assertEqual(code, 200)
                self.assertNotIn('testMembers', json.loads(raw))
                forwarded = mocked.return_value.request.call_args.args[3]
                self.assertEqual(forwarded['x-c2clab-test-member'], '4')
                self.assertNotIn('oai-authenticated-user-email', forwarded)
            self.assertEqual(request('/logout','POST','',{'Cookie':cookie,'Origin':server.origin})[0], 303)
            self.assertEqual(request('/api/data',headers={'Cookie':cookie})[0], 401)
        finally:
            server.shutdown()
            server.server_close()
            thread.join()

if __name__ == '__main__':
    unittest.main()
