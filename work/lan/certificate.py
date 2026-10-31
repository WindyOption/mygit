"""Generate a private LAN CA (10 years) and server certificate (1 year); never install trust."""
from datetime import datetime
import ipaddress
import os
from pathlib import Path
import subprocess
import sys

def generate(directory, address):
    ipaddress.IPv4Address(address)
    directory.mkdir(mode=0o700, parents=True, exist_ok=False)
    old = os.umask(0o077)
    def run(*args):
        subprocess.run(['/usr/bin/openssl', *args], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        run('req', '-x509', '-newkey', 'rsa:3072', '-sha256', '-nodes', '-days', '3650', '-subj', '/CN=C2CLAB Local Test CA '+datetime.now().strftime('%Y%m%d'), '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0', '-addext', 'keyUsage=critical,keyCertSign,cRLSign', '-keyout', str(directory/'ca.key'), '-out', str(directory/'ca.crt'))
        run('req', '-new', '-newkey', 'rsa:3072', '-sha256', '-nodes', '-subj', '/CN=C2CLAB LAN Test', '-keyout', str(directory/'server.key'), '-out', str(directory/'server.csr'))
        # This is generated certificate configuration, not application source.
        (directory/'extensions.cnf').write_text('basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:'+address+',IP:127.0.0.1\n')
        run('x509', '-req', '-in', str(directory/'server.csr'), '-CA', str(directory/'ca.crt'), '-CAkey', str(directory/'ca.key'), '-CAcreateserial', '-days', '365', '-sha256', '-extfile', str(directory/'extensions.cnf'), '-out', str(directory/'server.crt'))
    finally:
        os.umask(old)

if __name__ == '__main__':
    generate(Path(sys.argv[1]), sys.argv[2])
    print('已生成局域网证书：入口有效期 1 年、根证书约 10 年；尚未安装或信任。只分享 ca.crt，不分享任何 .key 文件。')
