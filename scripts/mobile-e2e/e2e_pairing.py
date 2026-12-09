#!/usr/bin/env python3
"""Checks link pairing over pinned HTTPS against a running web image.

  docker run -d --name ajb-web-check -p 127.0.0.1:3020:3000 -p 3443:3443 \
    -e APP_PASSWORD=test-pass-123 -e DATA_DIR=/app/data -e HTTPS_PORT=3443 -e PUBLIC_HOST=127.0.0.1 ajb-web-check
  python3 e2e_pairing.py [container]
"""
import base64, hashlib, http.client, json, ssl, subprocess, sys, time, urllib.parse

CONTAINER = sys.argv[1] if len(sys.argv) > 1 else 'ajb-web-check'
results = []


def check(name, ok, detail: object = ''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {str(detail)[:200]}'))


def new_link():
    out = subprocess.run(['docker', 'exec', CONTAINER, 'bun', 'apps/web/pair.ts', '127.0.0.1'],
                         capture_output=True, text=True, check=True).stdout.strip().splitlines()[-1]
    q = urllib.parse.parse_qs(urllib.parse.urlparse(out).query)
    return out, q['server'][0], q['code'][0], q['pin'][0]


def pinned(server, pin, method, path, body=None, token=None):
    """HTTPS that trusts the server only when its certificate matches the pin (like the app)."""
    url = urllib.parse.urlparse(server)
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    conn = http.client.HTTPSConnection(url.hostname, url.port, context=ctx, timeout=15)
    conn.connect()
    der = conn.sock.getpeercert(binary_form=True) or b''
    got = base64.urlsafe_b64encode(hashlib.sha256(der).digest()).decode().rstrip('=')
    if got != pin:
        conn.close()
        raise ssl.SSLError('pin mismatch')
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    conn.request(method, path, body=json.dumps(body) if body is not None else None, headers=headers)
    res = conn.getresponse()
    payload = res.read()
    conn.close()
    return res.status, json.loads(payload or b'null')


link, server, code, pin = new_link()
check('link has the jobbot scheme and an https server', link.startswith('jobbot://pair?') and server.startswith('https://'))

try:
    pinned(server, 'A' * 43, 'GET', '/api/mobile/session')
    check('wrong pin is refused', False, 'connected')
except ssl.SSLError:
    check('wrong pin is refused', True)

status, body = pinned(server, pin, 'POST', '/api/mobile/pair', {'code': code, 'deviceName': 'e2e phone'})
check('pairing returns a device token', status == 200 and len(body.get('token', '')) > 20, (status, body))
token = body.get('token')

status, body = pinned(server, pin, 'POST', '/api/mobile/pair', {'code': code, 'deviceName': 'again'})
check('a pairing link works only once', status == 401, (status, body))

status, body = pinned(server, pin, 'POST', '/api/mobile/fn/getJobs', {}, token)
check('device token calls a server function', status == 200 and isinstance(body.get('result'), list), (status, body))

_, _, code2, _ = new_link()
status, body = pinned(server, pin, 'POST', '/api/mobile/fn/getJobs', {}, code2)
check('an unused pairing code is not a session', status == 401, (status, body))

status, body = pinned(server, pin, 'POST', '/api/mobile/pair', {'code': 'made-up', 'deviceName': 'x'})
check('made-up code is refused', status == 401, (status, body))

status, body = pinned(server, pin, 'GET', '/api/mobile/session', None, token)
check('session check works over HTTPS', status == 200, (status, body))

subprocess.run(['docker', 'restart', CONTAINER], capture_output=True)
time.sleep(6)
_, _, _, pin_after = new_link()
check('certificate pin survives a restart', pin_after == pin, (pin, pin_after))

print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
