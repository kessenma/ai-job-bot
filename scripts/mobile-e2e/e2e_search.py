#!/usr/bin/env python3
"""Search sends the country; adding a result keeps its description.

Needs the web dev server on 3010 (APP_PASSWORD=test-pass-123, scratch DATA_DIR) and fake_services.py.
"""
import json, sqlite3, sys, time, urllib.request

B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3010'
DB = sys.argv[2] if len(sys.argv) > 2 else None
results = []


def check(name, ok, detail: object = ''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {str(detail)[:200]}'))


def raw(method, path, body=None, token=None):
    h = {'content-type': 'application/json'}
    if token:
        h['authorization'] = 'Bearer ' + token
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    return json.loads(urllib.request.urlopen(r).read())


T = raw('POST', '/api/mobile/session', {'password': 'test-pass-123', 'deviceName': 'e2e search'})['token']
task = raw('POST', '/api/mobile/task/searchMultiBoard', {'data': {'sites': ['indeed'], 'searchTerm': 'kotlin', 'country': 'germany'}}, T)
while task['status'] == 'running':
    time.sleep(1)
    task = raw('GET', '/api/mobile/task/' + task['id'], None, T)
first = (task.get('result') or {}).get('results', [{}])[0]
check('search passes the country to JobSpy', 'germany' in first.get('location', ''), first.get('location'))

url = f'https://jobs.example.com/desc-{int(time.time())}'
raw('POST', '/api/mobile/fn/addJobBoardResultToTracker', {'data': {
    'title': 'Kotlin Engineer', 'company': 'Desc GmbH', 'jobUrl': url, 'location': 'Berlin, Germany',
    'site': 'indeed', 'description': 'Wir suchen eine Kotlin Entwicklerin. Remote moeglich.'}}, T)
if DB:
    row = sqlite3.connect(DB).execute('select raw from job_descriptions where job_url = ?', (url,)).fetchone()
    check('added job keeps its description', bool(row) and 'Kotlin' in row[0], row)
raw('DELETE', '/api/mobile/session', None, T)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
