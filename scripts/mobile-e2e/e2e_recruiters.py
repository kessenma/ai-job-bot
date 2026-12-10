#!/usr/bin/env python3
"""Phase 3: recruiters, undisclosed clients, merging, follow-ups and the job timeline.

Needs scripts/mobile-e2e/dev-server.sh. Usage: e2e_recruiters.py <base_url> <scratch db path>
"""
import json, sqlite3, sys, time, urllib.request, urllib.error

B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3010'
DB = sys.argv[2]
RUN = str(int(time.time()))[-6:]
results = []


def check(name, ok, detail: object = ''):
    results.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else f'  -> {str(detail)[:400]}'))


def http(method, url, body=None, token=None):
    h = {'content-type': 'application/json'}
    if token:
        h['authorization'] = 'Bearer ' + token
    r = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method, headers=h)
    try:
        return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e:
        return {'httpError': e.code, 'body': e.read().decode()[:300]}


T = http('POST', B + '/api/mobile/session', {'password': 'test-pass-123', 'deviceName': 'e2e recruiters'})['token']


def fn(name, data=None):
    r = http('POST', f'{B}/api/mobile/fn/{name}', {'data': data} if data is not None else {}, T)
    return r.get('result', r)


db = sqlite3.connect(DB)
db.row_factory = sqlite3.Row
row = lambda sql, *a: db.execute(sql, a).fetchone()

agency = f'Hays {RUN}'
a = fn('logOutreach', {'contact': {'name': f'Anna Becker {RUN}', 'companyName': agency, 'role': 'agency_recruiter', 'linkedinUrl': 'https://www.linkedin.com/in/anna'},
                       'title': 'Senior React Native Developer', 'location': 'München', 'clientHint': 'fintech, ~200 people', 'followUpDays': 2, 'notes': 'Called me on Tuesday'})
j1 = row('select * from jobs where id = ?', a.get('jobId'))
hays = row('select * from companies where id = ?', j1['via_company_id']) if j1 else None
check('pitch with unnamed client: job via the agency, employer open', j1 and j1['company_id'] is None and j1['company'] == f'Client of {agency}'
      and j1['client_hint'] == 'fintech, ~200 people' and j1['application_status'] == 'Recruiter pitch', dict(j1) if j1 else a)
check('the recruiter\'s company is saved as an agency', hays and hays['kind'] == 'agency', dict(hays) if hays else None)
anna = row('select * from contacts where id = ?', a.get('contactId'))
check('contact saved with last contact and follow-up date', anna and anna['last_contact_at'] and anna['follow_up_at'] and anna['linkedin_url'], dict(anna) if anna else None)
fu = fn('getFollowUps')
check('follow-up due in 2 days is listed', any(f['id'] == a['contactId'] for f in fu), fu)
ag = next((c for c in fn('listCompanies', {'filter': 'agencies'}) if c['id'] == j1['via_company_id']), None)
check('agency list shows the contact and the role', ag and ag['contacts'] == 1 and ag['trackedJobs'] == 1, ag)

client = f'Payfin {RUN} GmbH'
b = fn('logOutreach', {'contact': {'name': f'Ben {RUN}', 'companyName': f'Michael Page {RUN}', 'role': 'agency_recruiter'},
                       'title': 'React Native Developer (m/w/d)', 'clientName': client, 'salaryMin': 70000, 'salaryMax': 85000})
j2 = row('select * from jobs where id = ?', b.get('jobId'))
check('pitch with a named client links the employer', j2 and j2['company_id'] and j2['company'] == client and j2['salary_min'] == 70000, dict(j2) if j2 else b)

r = fn('revealClient', {'jobId': a['jobId'], 'companyName': f'PAYFIN {RUN}'})
j1 = row('select * from jobs where id = ?', a['jobId'])
check('reveal links the same company by another spelling', j1['company_id'] == j2['company_id'] and j1['company'] == client and j1['via_company_id'] == hays['id'], dict(j1))
check('reveal offers the other recruiter\'s record of the role', [d['id'] for d in r.get('possibleDuplicates', [])] == [b['jobId']], r)

fn('mergeJobs', {'keepId': a['jobId'], 'dropId': b['jobId']})
check('merge removes the second record', row('select count(*) from jobs where id = ?', b['jobId'])[0] == 0)
j1 = row('select * from jobs where id = ?', a['jobId'])
check('merge fills salary from the other record', j1['salary_min'] == 70000, dict(j1))

fn('setJobStatus', {'jobId': a['jobId'], 'status': 'applied'})
fn('addJobNote', {'jobId': a['jobId'], 'notes': 'Sent CV in English'})
d = fn('getJobDetail', {'id': a['jobId']})
types = [e['type'] for e in d.get('timeline', [])]
check('timeline has both pitches, the reveal, the merge, applied and the note', sorted(types) == sorted(['outreach', 'outreach', 'client_revealed', 'merged', 'applied', 'note']), types)
check('timeline is newest first', types[0] == 'note', types)
check('detail shows employer, agency and contact', d['company']['name'] == client and d['via']['name'] == agency and d['contact']['name'] == f'Anna Becker {RUN}', {k: d.get(k) for k in ('company', 'via', 'contact')})
check('applied sets status and date', d['job']['applicationStatus'] == 'Applied' and d['job']['appliedAt'], d['job'])
ben_events = [e for e in d['timeline'] if e['contactName'] == f'Ben {RUN}' and e['type'] == 'outreach']
check('the second recruiter\'s pitch stays in the timeline', len(ben_events) == 1, d['timeline'])

c = fn('getContact', {'id': a['contactId']})
check('contact screen lists the pitched role', any(j['id'] == a['jobId'] for j in c.get('jobs', [])), c)
fn('setFollowUp', {'contactId': a['contactId'], 'at': None})
check('clearing the follow-up removes it from the list', not any(f['id'] == a['contactId'] for f in fn('getFollowUps')))

i = fn('logOutreach', {'contact': {'name': f'Clara {RUN}', 'companyName': f'Northwind Labs {RUN}', 'role': 'inhouse_recruiter'}, 'title': 'Mobile Engineer'})
ji = row('select * from jobs where id = ?', i.get('jobId'))
co = row('select * from companies where id = ?', ji['company_id']) if ji else None
check('in-house recruiter pitches their own company', ji and co and co['kind'] == 'employer' and ji['via_company_id'] is None and ji['company'] == co['name'], dict(ji) if ji else i)

err = http('POST', f'{B}/api/mobile/fn/logOutreach', {'data': {'contactId': a['contactId'], 'title': ' '}}, T)
check('a pitch without a role is refused with a message', 'httpError' in err and 'role' in err['body'], err)

http('DELETE', B + '/api/mobile/session', None, T)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
