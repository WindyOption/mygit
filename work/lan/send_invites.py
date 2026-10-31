"""Operator-invoked invitation delivery; never logs tokens or credentials."""
import argparse
from email.message import EmailMessage
import importlib.util
from pathlib import Path
import smtplib
import ssl
from urllib.parse import urlsplit
from gateway import Auth

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--db', type=Path, required=True)
    parser.add_argument('--origin', required=True)
    parser.add_argument('--send', action='store_true')
    parser.add_argument('--recipient', action='append', required=True, help='Explicit recipient; may be repeated')
    args = parser.parse_args()
    recipients = sorted(set(email.strip().lower() for email in args.recipient))
    if not recipients:
        raise SystemExit('请指定收件人')
    origin = urlsplit(args.origin)
    if origin.scheme != 'https' or origin.path or origin.query or origin.fragment or origin.username:
        raise SystemExit('必须填写经过证书验证的 HTTPS 测试入口')
    if not args.send:
        raise SystemExit('尚未发送。确认收件人可以正常访问入口且证书已受信任后，才使用 --send。')
    helper = Path(__file__).resolve().parents[2]/'outputs'/'c2clab-mail-setup.py'
    spec = importlib.util.spec_from_file_location('mail_setup', helper)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    auth = Auth(args.db)
    try:
        password = module.load_secret(module.PRIVATE)
        with smtplib.SMTP_SSL(module.HOST, module.PORT, context=ssl.create_default_context(), timeout=20) as smtp:
            smtp.login(module.ACCOUNT, password)
            for email in recipients:
                token = auth.invite(email)
                msg = EmailMessage()
                msg['From'] = module.ACCOUNT
                msg['To'] = email
                msg['Subject'] = 'C2CLAB 局域网测试账号激活'
                msg.set_content('你已获邀测试 C2CLAB。请连接公司同一 Wi-Fi，确认浏览器没有证书警告后打开以下链接：\n\n'+args.origin+'/activate?token='+token+'\n\n链接 24 小时有效且仅可使用一次。请设置独立的工作台密码，不要使用邮箱专用密码。无需 ChatGPT 账号。请勿转发此邮件。\n这是测试副本，操作不影响正式工作台。')
                smtp.send_message(msg)
                print(email + '：激活邮件已交给邮件服务器。')
    except Exception:
        raise SystemExit('发送未全部完成；请检查邮箱配置和收件情况。未输出密码或激活链接，可重新发送使旧链接失效。')
