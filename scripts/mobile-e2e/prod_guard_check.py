#!/usr/bin/env python3
"""Calls every server function in a production web build without signing in.

Expect only the three public sign-in functions to answer; everything else must say "Not signed in".
  docker build -f apps/web/Dockerfile --target runner -t ajb-web-check .
  docker run -d --name ajb-web-check -p 127.0.0.1:3020:3000 -e APP_PASSWORD=test-pass-123 -e DATA_DIR=/app/data ajb-web-check
  python3 prod_guard_check.py
"""
import json, subprocess, sys, urllib.request, urllib.error

B = 'http://127.0.0.1:3020'
EMPTY = json.dumps({"t": {"t": 10, "i": 0, "p": {"k": ["data"], "v": [{"t": 10, "i": 1, "p": {"k": [], "v": []}, "o": 0}]}, "o": 0}, "f": 63, "m": []}).encode()
out = subprocess.run(['docker', 'exec', 'ajb-web-check', 'sh', '-c',
                      r'grep -rhoE "\"[0-9a-f]{64}\"" /app/apps/web/dist/client/assets/*.js | sort -u'],
                     capture_output=True, text=True).stdout.split()
ids = [i.strip('"') for i in out]


def send(fid, method):
    h = {'x-tsr-serverFn': 'true'}
    data = None
    if method == 'POST':
        h['content-type'] = 'application/json'
        data = EMPTY
    r = urllib.request.Request(f'{B}/_serverFn/{fid}', headers=h, data=data, method=method)
    try:
        return urllib.request.urlopen(r, timeout=15).read().decode()
    except urllib.error.HTTPError as e:
        return e.read().decode()


open_fns = []
for fid in ids:
    body = send(fid, 'POST')
    if 'expected GET' in body:
        body = send(fid, 'GET')
    if 'Not signed in' not in body:
        open_fns.append(body[:120])
print(f'{len(ids)} server functions, {len(ids) - len(open_fns)} refused, {len(open_fns)} answered')
for b in open_fns:
    print('  answered:', b)
sys.exit(0 if len(open_fns) <= 3 else 1)
