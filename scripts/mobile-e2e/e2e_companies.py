#!/usr/bin/env python3
"""Phase 2: companies and the careers-page watchlist through the mobile API.

Needs fake_services.py (careers feeds on 8086/ats) and scripts/mobile-e2e/dev-server.sh.
Usage: e2e_companies.py <base_url> <scratch db path>
"""
import json, sqlite3, sys, time, urllib.request, urllib.error

B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3010'
DB = sys.argv[2]
FAKE = 'http://127.0.0.1:8086'
RUN = str(int(time.time()))[-6:]
results = []


def check(name, ok, detail: object = ''):
    results.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {str(detail)[:300]}'))


def http(method, url, body=None, token=None):
    h = {'content-type': 'application/json'}
    if token:
        h['authorization'] = 'Bearer ' + token
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    try:
        return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e:
        return {'httpError': e.code, 'body': e.read().decode()[:300]}


T = http('POST', B + '/api/mobile/session', {'password': 'test-pass-123', 'deviceName': 'e2e companies'})['token']


def fn(name, data=None):
    r = http('POST', f'{B}/api/mobile/fn/{name}', {'data': data} if data is not None else {}, T)
    return r.get('result', r)


def task(name, data):
    t = http('POST', f'{B}/api/mobile/task/{name}', {'data': data}, T)
    while t.get('status') == 'running':
        time.sleep(0.3)
        t = http('GET', f"{B}/api/mobile/task/{t['id']}", None, T)
    return t.get('result', t)


def gh_job(i, title):
    return {'id': i, 'title': title, 'location': {'name': 'Berlin'}, 'absolute_url': f'https://boards.greenhouse.io/nw{RUN}/jobs/{i}',
            'content': '&lt;p&gt;Build our &lt;b&gt;app&lt;/b&gt;.&lt;/p&gt;', 'first_published': '2026-12-01T10:00:00Z'}


def set_feed(key, value):
    http('POST', FAKE + '/control', {'ats': {**STATE, key: value}})
    STATE[key] = value


STATE = {}
slug = f'nw{RUN}'
set_feed(f'greenhouse/{slug}', {'jobs': [gh_job(1, 'React Native Engineer (m/w/d)'), gh_job(2, 'Office Manager')]})

added = fn('addCompany', {'input': f'https://boards.greenhouse.io/{slug}'})
cid = added.get('id')
check('add by careers link finds the platform', added.get('board', {}).get('platform') == 'greenhouse', added)
r = task('setCompanyWatched', {'id': cid, 'watched': True})
check('watching checks the board right away', r.get('open') == 2 and r.get('added') == 0, r)
news = fn('getWatchNews')
check('first check is not news', not any(i['companyId'] == cid for i in news['items']), news)

set_feed(f'greenhouse/{slug}', {'jobs': [gh_job(1, 'React Native Engineer (m/w/d)'), gh_job(2, 'Office Manager'),
                                          gh_job(3, 'Senior Mobile Developer'), gh_job(4, 'Accountant')]})
r = task('checkCompanyNow', {'id': cid})
check('a later check finds the new openings', r.get('added') == 2 and r.get('open') == 4, r)
news = fn('getWatchNews')
mine = [i for i in news['items'] if i['companyId'] == cid]
check('only the matching new opening is news', [i['title'] for i in mine] == ['Senior Mobile Developer'], mine)
lst = fn('listCompanies', {'filter': 'watching'})
me = next((c for c in lst if c['id'] == cid), None)
check('list shows open and new counts', me and me['openRoles'] == 4 and me['newRoles'] == 1 and me['platform'] == 'greenhouse', me)

set_feed(f'greenhouse/{slug}', {'jobs': [gh_job(1, 'React Native Engineer (m/w/d)'), gh_job(3, 'Senior Mobile Developer'), gh_job(4, 'Accountant')]})
task('checkCompanyNow', {'id': cid})
co = fn('getCompany', {'id': cid})
check('a removed opening drops off', len(co['roles']) == 3 and not any(x['title'] == 'Office Manager' for x in co['roles']), co.get('roles'))
check('matching openings are listed first', [x['matches'] for x in co['roles']] == [True, True, False], [(x['title'], x['matches']) for x in co['roles']])

saved = fn('addFeedItemToTracker', {'id': mine[0]['id']})
db = sqlite3.connect(DB)
db.row_factory = sqlite3.Row
job = db.execute('select * from jobs where id = ?', (saved.get('id'),)).fetchone()
check('adding an opening links the job to the company', job and job['company_id'] == cid and 'greenhouse' in (job['job_url'] or ''), dict(job) if job else saved)
desc = db.execute('select raw from job_descriptions where job_url = ?', (job['job_url'],)).fetchone() if job else None
check('the opening text is kept (HTML removed)', desc and desc[0] == 'Build our app.', desc and desc[0])
check('an added opening is no longer news', not any(i['companyId'] == cid for i in fn('getWatchNews')['items']))
co = fn('getCompany', {'id': cid})
check('company screen lists the tracked job', any(j['id'] == saved.get('id') for j in co['jobs']), co.get('jobs'))

bad = fn('addCompany', {'input': f'https://jobs.lever.co/gone{RUN}'})
r = task('setCompanyWatched', {'id': bad['id'], 'watched': True})
co = fn('getCompany', {'id': bad['id']})
check('a missing board shows a readable error', 'not found' in (r.get('error') or '') and co['company']['lastCheckError'], r)

xml = f"""<?xml version="1.0"?><workzag-jobs><position><id>77</id><subcompany>Acme</subcompany><office>München</office>
<name>React Native Entwickler (m/w/d)</name><jobDescriptions><jobDescription><name>Aufgaben</name><value><![CDATA[<p>Apps bauen</p>]]></value></jobDescription></jobDescriptions>
<employmentType>permanent</employmentType><createdAt>2026-12-02T10:00:00+00:00</createdAt></position></workzag-jobs>"""
set_feed(f'personio/acme{RUN}', xml)
p = fn('addCompany', {'input': f'https://acme{RUN}.jobs.personio.de/job/77', 'watch': True})
co = fn('getCompany', {'id': p['id']})
role = co['roles'][0] if co['roles'] else {}
check('Personio XML feed is read', role.get('title') == 'React Native Entwickler (m/w/d)' and role.get('location') == 'München'
      and role.get('applyUrl') == f'https://acme{RUN}.jobs.personio.de/job/77', role)

a1 = fn('addCompany', {'input': f'Initech {RUN} GmbH'})
a2 = fn('addCompany', {'input': f'INITECH {RUN}'})
check('same company by another spelling is not added twice', a1['id'] == a2['id'] and a1.get('board') is None, [a1, a2])

fn('addJobBoardResultToTracker', {'title': 'Dev', 'company': f'Globex {RUN} SE', 'jobUrl': f'https://jobs.lever.co/globex{RUN}/123', 'location': 'Berlin', 'site': 'indeed'})
g = db.execute('select * from companies where name = ?', (f'Globex {RUN} SE',)).fetchone()
check('a tracked job on Lever remembers the careers board (not watched)', g and g['ats_platform'] == 'lever' and g['ats_slug'] == f'globex{RUN}' and not g['watched'], dict(g) if g else None)

kw = fn('setWatchKeywords', {'keywords': ['Accountant', ' ']})
news = fn('getWatchNews')
fn('setWatchKeywords', {'keywords': []})
check('keywords decide what counts as news', kw == ['accountant'] and news['keywords'] == ['accountant'], [kw, news.get('keywords')])

fn('mergeCompanies', {'fromId': a1['id'], 'intoId': cid})
check('merging removes the duplicate company', db.execute('select count(*) from companies where id = ?', (a1['id'],)).fetchone()[0] == 0)

http('DELETE', B + '/api/mobile/session', None, T)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
