#!/usr/bin/env python3
"""Phase 4: interviews through the mobile API.

Needs scripts/mobile-e2e/dev-server.sh. Usage: e2e_interviews.py <base_url> <scratch db path>
"""
import datetime as dt, json, sqlite3, sys, time, urllib.request, urllib.error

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


T = http('POST', B + '/api/mobile/session', {'password': 'test-pass-123', 'deviceName': 'e2e interviews'})['token']


def fn(name, data=None):
    r = http('POST', f'{B}/api/mobile/fn/{name}', {'data': data} if data is not None else {}, T)
    return r.get('result', r)


def at(hours):
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=hours)).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


db = sqlite3.connect(DB)
job = fn('addJobBoardResultToTracker', {'title': 'React Native Engineer', 'company': f'Interview Co {RUN}', 'jobUrl': f'https://jobs.example.com/iv-{RUN}', 'location': 'Berlin', 'site': 'arbeitnow'})
jid = job['id']
i1 = fn('addInterview', {'jobId': jid, 'stage': 'technical', 'startsAt': at(24), 'durationMin': 60, 'format': 'video', 'locationOrLink': 'https://meet.example.com/abc', 'prepNotes': 'Revise hooks'})
status = db.execute('select application_status from jobs where id = ?', (jid,)).fetchone()[0]
check('adding an interview sets the job to Interviewing', i1.get('id') and status == 'Interviewing', [i1, status])
up = fn('getUpcomingInterviews')
check('it is listed as upcoming with the job', any(u['id'] == i1['id'] and u['company'] == f'Interview Co {RUN}' for u in up['upcoming']), up)

fn('updateInterview', {'id': i1['id'], 'startsAt': at(48)})
cal = fn('getInterviewCalendar', {'id': i1['id']})
check('calendar link and .ics carry the new time', 'calendar.google.com' in cal['googleCalendarUrl'] and 'dates=' in cal['googleCalendarUrl']
      and 'DTSTART:' in cal['ics'] and 'meet.example.com' in cal['ics'], cal)

i2 = fn('addInterview', {'jobId': jid, 'stage': 'screen', 'startsAt': at(-3), 'durationMin': 30, 'format': 'phone'})
up = fn('getUpcomingInterviews')
check('a past interview waits for its outcome', any(u['id'] == i2['id'] for u in up['awaitingOutcome']) and not any(u['id'] == i2['id'] for u in up['upcoming']), up)
fn('setInterviewOutcome', {'id': i2['id'], 'outcome': 'passed', 'notes': 'Nice chat'})
up = fn('getUpcomingInterviews')
check('with an outcome it is no longer waiting', not any(u['id'] == i2['id'] for u in up['awaitingOutcome']), up)

fn('updateInterview', {'id': i1['id'], 'cancelled': True})
up = fn('getUpcomingInterviews')
check('a cancelled interview leaves the upcoming list', not any(u['id'] == i1['id'] for u in up['upcoming']), up)

i3 = fn('addInterview', {'jobId': jid, 'stage': 'final', 'startsAt': at(-1), 'durationMin': 45, 'format': 'onsite', 'locationOrLink': 'Torstraße 1, Berlin'})
fn('setInterviewOutcome', {'id': i3['id'], 'outcome': 'rejected', 'notes': 'Wanted more native iOS'})
status = db.execute('select application_status from jobs where id = ?', (jid,)).fetchone()[0]
check('rejected after an interview sets the job to Rejected', status == 'Rejected', status)

d = fn('getJobDetail', {'id': jid})
notes = [e['notes'] for e in d['timeline']]
check('job screen lists all three interviews', len(d['interviews']) == 3, d['interviews'])
check('timeline: scheduled, moved, passed, cancelled, rejected', any('scheduled' in (n or '') for n in notes) and any('moved' in (n or '') for n in notes)
      and any('Passed the screening call' in (n or '') for n in notes) and any('cancelled' in (n or '') for n in notes)
      and any('Rejected after the final interview' in (n or '') for n in notes), notes)

bad = http('POST', f'{B}/api/mobile/fn/addInterview', {'data': {'jobId': jid, 'stage': 'team', 'startsAt': 'next tuesday-ish'}}, T)
check('an unreadable time is refused with a message', 'httpError' in bad and 'could not be read' in bad['body'], bad)

http('DELETE', B + '/api/mobile/session', None, T)
print(f'{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
