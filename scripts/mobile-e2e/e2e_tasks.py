#!/usr/bin/env python3
"""Search -> add -> dry run -> approve -> submit through the mobile task API.

Needs: web dev server on 3010 (APP_PASSWORD=test-pass-123, scratch DATA_DIR with an apply_profile row)
and fake_services.py running (fake JobSpy 8085 + Playwright 8084).
"""
import json, sys, time, urllib.request, urllib.error
B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3010'
if len(sys.argv) > 2:  # scratch DB path: add the apply profile the dry run needs
    import sqlite3
    con = sqlite3.connect(sys.argv[2])
    if not con.execute('select 1 from apply_profile').fetchone():
        con.execute("insert into apply_profile (first_name, last_name, email, updated_at) values ('Test', 'User', 'test@example.com', datetime('now'))")
        con.commit()
results = []
def check(name, ok, detail=''):
    results.append(ok); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {str(detail)[:200]}'))
def raw(method, path, body=None, token=None):
    h = {'content-type': 'application/json'}
    if token: h['authorization'] = 'Bearer ' + token
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    try:
        resp = urllib.request.urlopen(r); return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300]
s, b = raw('POST', '/api/mobile/session', {'password': 'test-pass-123', 'deviceName': 'e2e tasks'})
T = b['token']
req = lambda m, p, body=None: raw(m, p, body, T)
def run_task(name, data):
    s, t = req('POST', f'/api/mobile/task/{name}', {'data': data})
    if s != 202: return {'status': 'http', 'error': t}
    for _ in range(60):
        time.sleep(1)
        s, t = req('GET', f'/api/mobile/task/{t["id"]}')
        if t['status'] != 'running': return t
    return t
s, b = raw('POST', '/api/mobile/task/searchMultiBoard', {'data': {}})
check('task without token is 401', s == 401, b)
s, b = req('POST', '/api/mobile/task/getJobs', {})
check('unlisted task is 404', s == 404, b)
t = run_task('searchMultiBoard', {'sites': ['indeed'], 'searchTerm': f'e2e {int(time.time())}'})
check('search task finishes', t['status'] == 'done' and t['result']['total'] > 0, t)
r = t['result']['results'][0]
s, b = req('POST', '/api/mobile/fn/addJobBoardResultToTracker', {'data': {'title': r['title'], 'company': r['company'], 'jobUrl': r['jobUrl'] + f'?t={time.time()}', 'location': r['location'], 'site': r['site']}})
check('add result to tracker', s == 200, b)
url = r['jobUrl'] + f'?dry={time.time()}'
t = run_task('queueDryRun', {'jobUrl': url, 'company': r['company'], 'role': r['title']})
check('dry run task queues an item', t['status'] == 'done' and t['result']['status'] == 'pending', t)
qid = t['result']['id']
s, q = req('POST', '/api/mobile/fn/getApplicationQueue')
item = next((i for i in q['result'] if i['id'] == qid), None)
check('queue lists the item without screenshot data', item is not None and 'screenshotImage' not in item, q)
s, b = req('POST', '/api/mobile/fn/markReviewed', {'data': {'id': qid, 'action': 'approved'}})
check('approve item', s == 200, b)
t = run_task('submitApproved', {'ids': [qid]})
check('submit task finishes', t['status'] == 'done' and t['result']['submitted'] == 1, t)
s, q = req('POST', '/api/mobile/fn/getApplicationQueue')
item = next((i for i in q['result'] if i['id'] == qid), {})
check('item is submitted', item.get('status') == 'submitted', item)
s, b = req('GET', '/api/mobile/task/not-a-task')
check('unknown task id is 404', s == 404, b)
req('DELETE', '/api/mobile/session')
print(f'\n{sum(results)}/{len(results)} passed'); sys.exit(0 if all(results) else 1)
