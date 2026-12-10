#!/usr/bin/env python3
"""Phase 1: German sources (Arbeitsagentur, Arbeitnow, Himalayas) through the mobile API.

Needs fake_services.py and the web dev server started with
  ARBEITSAGENTUR_URL=http://127.0.0.1:8086/ba ARBEITNOW_URL=http://127.0.0.1:8086/arbeitnow HIMALAYAS_URL=http://127.0.0.1:8086/himalayas
Usage: e2e_german_sources.py <base_url> <scratch db path>
"""
import json, sqlite3, sys, time, urllib.request, urllib.error

B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3010'
DB = sys.argv[2]
results = []


def check(name, ok, detail: object = ''):
    results.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {str(detail)[:300]}'))


def raw(method, path, body=None, token=None):
    h = {'content-type': 'application/json'}
    if token:
        h['authorization'] = 'Bearer ' + token
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    try:
        return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e:
        return {'httpError': e.code, 'body': e.read().decode()[:300]}


T = raw('POST', '/api/mobile/session', {'password': 'test-pass-123', 'deviceName': 'e2e german'})['token']
fn = lambda name, data=None: raw('POST', f'/api/mobile/fn/{name}', {'data': data} if data is not None else {}, T)


def search(**kw):
    task = raw('POST', '/api/mobile/task/searchMultiBoard', {'data': {'searchTerm': 'React Native', 'resultsWanted': 30, **kw}}, T)
    while task.get('status') == 'running':
        time.sleep(0.5)
        task = raw('GET', '/api/mobile/task/' + task['id'], None, T)
    return task


src = fn('listJobSources').get('result', [])
ids = [s['id'] for s in src]
check('listJobSources offers the German sources', all(i in ids for i in ['arbeitsagentur', 'arbeitnow', 'himalayas']), src)
check('JobSpy is marked scraped and off by default', any(s['id'] == 'jobspy' and s['scraped'] and not s['defaultOn'] for s in src), src)

task = search(sites=['arbeitsagentur', 'arbeitnow', 'himalayas'])
res = (task.get('result') or {}).get('results', [])
by = lambda company: next((r for r in res if r['company'].startswith(company)), None)
nw = by('Northwind')
check('search finishes without source errors', task.get('status') == 'done' and not task['result'].get('errors'), task)
check('BA ad: clean title, salary, permanent, home office', nw and nw['title'] == 'React Native Engineer' and nw['salaryMin'] == 70000
      and nw['employmentType'] == 'permanent' and nw['homeOffice'] == 'hybrid', nw)
check('BA ad: apply link is the employer page, source link is BA', nw and 'personio' in nw['applyUrl'] and 'arbeitsagentur.de' in nw['sourceUrl'], nw)
check('same job on Arbeitnow is merged into it', nw and nw.get('alsoOn') == ['arbeitnow'] and sum(1 for r in res if r['company'].startswith('Northwind')) == 1, res)
hays, tb = by('Hays'), by('Talentbr')
check('agency ads are tagged (temp agency and placement agency)', hays and hays['agency'] and tb and tb['agency'], [hays, tb])
check('fixed-term ad has its length', hays and hays['employmentType'] == 'fixed_term' and hays['fixedTermMonths'] == 18, hays)
hm = by('Remote First')
check('Himalayas remote ad with salary', hm and hm['isRemote'] and hm['salaryMin'] == 80000 and hm['source'] == 'himalayas', hm)
gx = by('Globex')
check('German-language ad is detected', gx and gx['adLanguage'] == 'de', gx)

res2 = search(sites=['arbeitsagentur', 'arbeitnow', 'himalayas'], hideAgencies=True)['result']['results']
check('Hide agencies leaves them out', res2 and not any(r.get('agency') for r in res2), [r['company'] for r in res2])
res3 = search(sites=['arbeitsagentur', 'arbeitnow', 'himalayas'], englishOnly=True)['result']['results']
check('English only leaves German ads out', res3 and not any(r.get('adLanguage') == 'de' for r in res3), [(r['company'], r.get('adLanguage')) for r in res3])

t4 = search(sites=['arbeitsagentur', 'no-such-source'])
check('unknown source is reported, the rest still answers', t4['status'] == 'done' and 'no-such-source' in t4['result']['errors'] and t4['result']['results'], t4)

add = lambda r: fn('addJobBoardResultToTracker', {k: r.get(k) for k in [
    'title', 'company', 'jobUrl', 'location', 'site', 'description', 'applyUrl', 'sourceUrl', 'sourceRef', 'salaryMin', 'salaryMax',
    'salaryCurrency', 'employmentType', 'fixedTermMonths', 'homeOffice', 'adLanguage', 'agency']})
a = add(nw)
db = sqlite3.connect(DB)
db.row_factory = sqlite3.Row
job = db.execute('select * from jobs where source_ref = ?', (nw['sourceRef'],)).fetchone()
check('added BA job keeps salary, contract, reference', job and job['salary_min'] == 70000 and job['employment_type'] == 'permanent' and job['home_office'] == 'hybrid', dict(job) if job else a)
desc = db.execute('select raw from job_descriptions where job_url = ?', (job['job_url'],)).fetchone() if job else None
check('added job keeps the merged description', desc and 'React Native' in desc[0], desc and desc[0])
co = db.execute('select * from companies where id = ?', (job['company_id'],)).fetchone() if job else None
check('added job is linked to its company', co and co['name'] == 'Northwind Mobile GmbH' and co['kind'] == 'employer', dict(co) if co else None)
ev = db.execute('select type from job_events where job_id = ?', (job['id'],)).fetchall() if job else []
check('a "saved" event starts the timeline', [e[0] for e in ev] == ['saved'], ev)

add(hays)
hj = db.execute('select * from jobs where source_ref = ?', (hays['sourceRef'],)).fetchone()
agency = db.execute('select * from companies where id = ?', (hj['via_company_id'],)).fetchone() if hj else None
hd = db.execute('select raw from job_descriptions where job_url = ?', (hj['job_url'],)).fetchone() if hj else None
check('BA ad without text gets it from the detail call', hd and 'Volltext' in hd[0], hd and hd[0])
check('agency ad: employer unknown, agency saved', hj and hj['company_id'] is None and hj['company'] == 'Client of Hays Professional Solutions GmbH'
      and agency and agency['kind'] == 'agency', dict(hj) if hj else None)
again = add(nw).get('result') or {}
check('adding the same ad again is a duplicate', again.get('duplicate') is True, again)

raw('DELETE', '/api/mobile/session', None, T)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
