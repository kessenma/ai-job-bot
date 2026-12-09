#!/usr/bin/env python3
"""End-to-end checks for the mobile API and the web sign-in guard.

Run against a local web dev server:
  APP_PASSWORD=test-pass-123 DATA_DIR=<scratch> bun --bun vite dev --port 3010 --host 127.0.0.1
  python3 e2e_mobile_api.py [base_url]
"""
import base64, json, re, sys, urllib.request, urllib.error

B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3010'
PASSWORD = 'test-pass-123'
results = []


def req(method, path, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    h = {'content-type': 'application/json'} if data else {}
    h.update(headers or {})
    r = urllib.request.Request(B + path, data=data, method=method, headers=h)
    try:
        resp = urllib.request.urlopen(r)
        return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def check(name, ok, detail=''):
    results.append((name, ok))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {detail[:200]}'))


# --- phone sign-in ---
s, b = req('GET', '/api/mobile/session')
check('session GET without token is 401', s == 401, b)
s, b = req('POST', '/api/mobile/session', {'password': 'wrong'})
check('wrong password is 401', s == 401, b)
s, b = req('POST', '/api/mobile/session', {'password': PASSWORD, 'deviceName': 'e2e phone'})
check('right password returns a token', s == 200 and 'token' in json.loads(b), b)
token = json.loads(b).get('token', '')
auth = {'authorization': f'Bearer {token}'}
s, b = req('GET', '/api/mobile/session', headers=auth)
check('session GET with token is 200', s == 200 and json.loads(b).get('name') == 'e2e phone', b)

# --- function calls ---
s, b = req('POST', '/api/mobile/fn/getJobs')
check('fn without token is 401', s == 401, b)
s, b = req('POST', '/api/mobile/fn/getJobs', headers={'authorization': 'Bearer nope'})
check('fn with bad token is 401', s == 401, b)
s, b = req('POST', '/api/mobile/fn/getJobs', headers=auth)
check('getJobs returns a list', s == 200 and isinstance(json.loads(b).get('result'), list), b)
s, b = req('POST', '/api/mobile/fn/loginWithPassword', headers=auth)
check('unlisted function is 404', s == 404, b)
s, b = req('POST', '/api/mobile/fn/__proto__', headers=auth)
check('prototype key is 404', s == 404, b)
for name in sys.argv[2:]:
    s, b = req('POST', f'/api/mobile/fn/{name}', headers=auth)
    check(f'{name} answers 200', s == 200, b)
s, b = req('POST', '/api/mobile/fn/getSignedInDevices', headers=auth)
devices = json.loads(b).get('result', []) if s == 200 else []
check('device is listed', any(d.get('name') == 'e2e phone' for d in devices), b)

# --- web server functions need a session ---
src = urllib.request.urlopen(B + '/src/lib/jobs.api.ts').read().decode()
fid = re.findall(r'createClientRpc\("([^"]+)"\)', src)[0]
r = urllib.request.Request(B + '/_serverFn/' + fid, headers={'x-tsr-serverFn': 'true'})
body = urllib.request.urlopen(r).read().decode()
check('anonymous web getJobs is refused', 'Not signed in' in body, body)

# --- sign out ---
s, b = req('DELETE', '/api/mobile/session', headers=auth)
check('DELETE session signs out', s == 200, b)
s, b = req('POST', '/api/mobile/fn/getJobs', headers=auth)
check('token no longer works', s == 401, b)

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} passed')
sys.exit(1 if failed else 0)
