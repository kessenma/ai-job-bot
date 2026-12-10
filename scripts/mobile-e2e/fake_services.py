#!/usr/bin/env python3
"""Fake JobSpy (8085), Playwright (8084) and German job sources (8086) for local end-to-end checks.

German sources on 8086 (no delay): /ba (Arbeitsagentur), /arbeitnow, /himalayas, /ats/<platform>/<slug>.
Point the web server at them with ARBEITSAGENTUR_URL=http://127.0.0.1:8086/ba,
ARBEITNOW_URL=http://127.0.0.1:8086/arbeitnow and HIMALAYAS_URL=http://127.0.0.1:8086/himalayas.

Both answer after a delay so the app's background tasks outlive the HTTP request that started them.
"""
import base64, json, sys, threading, time
from urllib.parse import parse_qs, urlparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DELAY = float(sys.argv[1]) if len(sys.argv) > 1 else 3.0
PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='


BA_JOBS = [
    {'referenznummer': '10001-1-S', 'stellenangebotsTitel': 'React Native Engineer (m/w/d)', 'firma': 'Northwind Mobile GmbH',
     'stellenlokationen': [{'adresse': {'ort': 'Berlin', 'land': 'DEUTSCHLAND'}}], 'gehaltsspanneVon': 70000, 'gehaltsspanneBis': 75000,
     'verguetungsangabe': 'JAHRESGEHALT', 'vertragsdauer': 'UNBEFRISTET', 'homeofficemoeglich': True,
     'veroeffentlichungszeitraum': {'von': '2026-12-08'}, 'externeURL': 'https://northwind.jobs.personio.de/job/1?utm_source=arbeitsagentur'},
    {'referenznummer': '10002-2-S', 'stellenangebotsTitel': 'Senior React Native Entwickler (m/w/d)', 'firma': 'Hays Professional Solutions GmbH',
     'stellenlokationen': [{'adresse': {'ort': 'Köln', 'land': 'DEUTSCHLAND'}}], 'vertragsdauer': 'BEFRISTET', 'befristungInMonaten': 18,
     'veroeffentlichungszeitraum': {'von': '2026-12-07'}},
    {'referenznummer': '10003-3-S', 'stellenangebotsTitel': 'React Native App Entwickler (m/w/d)', 'firma': 'Talentbrücke Personal GmbH',
     'stellenlokationen': [{'adresse': {'ort': 'Hamburg', 'land': 'DEUTSCHLAND'}}], 'vertragsdauer': 'UNBEFRISTET',
     'veroeffentlichungszeitraum': {'von': '2026-12-06'}},
]
BA_AGENCY = {'pav': ['10003-3-S'], 'zeitarbeit': ['10002-2-S']}
ARBEITNOW = {
    1: [{'slug': 'react-native-engineer-northwind-berlin-1', 'company_name': 'Northwind Mobile GmbH', 'title': 'React Native Engineer (m/w/d)',
         'description': '<p>We build apps. <b>React Native</b> and TypeScript.</p>', 'remote': False,
         'url': 'https://www.arbeitnow.com/jobs/companies/northwind/react-native-engineer-1', 'tags': ['React Native'], 'job_types': ['fulltime permanent'],
         'location': 'Berlin', 'created_at': 1796700000}],
    2: [{'slug': 'mobile-dev-globex-munich-2', 'company_name': 'Globex SE', 'title': 'Mobile Developer React Native',
         'description': '<p>Wir suchen eine Entwicklerin für unsere App und das Team.</p>', 'remote': True,
         'url': 'https://www.arbeitnow.com/jobs/companies/globex/mobile-dev-2', 'tags': [], 'job_types': ['fulltime permanent'],
         'location': 'München', 'created_at': 1796600000}],
}
HIMALAYAS = [{'title': 'Senior React Native Developer', 'companyName': 'Remote First Ltd', 'employmentType': 'Full Time',
              'minSalary': 80000, 'maxSalary': 100000, 'salaryPeriod': 'annual', 'currency': 'EUR', 'locationRestrictions': ['Germany'],
              'description': '<p>Work from anywhere in Germany. You will build our app.</p>', 'pubDate': 1796800000, 'expiryDate': 1999999999,
              'applicationLink': 'https://himalayas.app/companies/remote-first/jobs/senior-rn?utm_source=api',
              'guid': 'https://himalayas.app/companies/remote-first/jobs/senior-rn'}]
STATE = {'ats': {}}  # set via POST /control: {"ats": {"personio/acme": [postings...]}}


def german_get(handler, url):
    q = {k: v[0] for k, v in parse_qs(url.query).items()}
    path = url.path
    if path.startswith('/ba/pc/v6/jobs'):
        jobs = BA_JOBS
        for flag in ('pav', 'zeitarbeit'):
            if q.get(flag) == 'true':
                jobs = [j for j in jobs if j['referenznummer'] in BA_AGENCY[flag]]
            elif q.get(flag) == 'false':
                jobs = [j for j in jobs if j['referenznummer'] not in BA_AGENCY[flag]]
        was = q.get('was', '').lower()
        words = [w for w in was.split() if w not in ('developer', 'entwickler')]
        jobs = [j for j in jobs if all(w in j['stellenangebotsTitel'].lower() for w in words)]
        return handler._json({'ergebnisliste': jobs, 'maxErgebnisse': len(jobs)})
    if path.startswith('/ba/pc/v4/jobdetails/'):
        refnr = base64.b64decode(path.rsplit('/', 1)[1]).decode()
        return handler._json({'referenznummer': refnr, 'stellenangebotsBeschreibung': f'Volltext der Anzeige {refnr}. Wir bieten ein tolles Team.'})
    if path.startswith('/arbeitnow'):
        page = int(q.get('page', '1'))
        nxt = f'http://127.0.0.1:8086/arbeitnow?page={page + 1}' if page + 1 in ARBEITNOW else None
        return handler._json({'data': ARBEITNOW.get(page, []), 'links': {'next': nxt}})
    if path.startswith('/himalayas'):
        return handler._json({'jobs': HIMALAYAS if q.get('page', '1') == '1' else [], 'totalCount': len(HIMALAYAS)})
    if path.startswith('/ats/'):
        key = path[len('/ats/'):].strip('/')
        if key not in STATE['ats']:
            return handler._json({'error': 'not found'}, 404)
        value = STATE['ats'][key]
        if isinstance(value, str):  # XML or RSS feeds
            data = value.encode()
            handler.send_response(200)
            handler.send_header('content-type', 'application/xml')
            handler.send_header('content-length', str(len(data)))
            handler.end_headers()
            return handler.wfile.write(data)
        return handler._json(value)
    return handler._json({'error': f'not faked: {path}'}, 404)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, body, status=200):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('content-type', 'application/json')
        self.send_header('content-length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.server.server_address[1] == 8086:
            return german_get(self, urlparse(self.path))
        self._json({'status': 'ok'})

    def do_POST(self):
        length = int(self.headers.get('content-length') or 0)
        body = json.loads(self.rfile.read(length) or b'{}')
        if self.server.server_address[1] == 8086 and self.path == '/control':
            STATE.update(body)
            return self._json({'ok': True})
        time.sleep(DELAY)
        port = self.server.server_address[1]
        if port == 8085 and self.path == '/search':
            term = body.get('search_term', '')
            results = [
                {
                    'title': f'{term.title()} Engineer {i}',
                    'company': f'Fake Co {i}',
                    'location': f"Berlin ({body.get('country', 'no country')})",
                    'jobUrl': f'https://jobs.example.com/{i}',
                    'site': (body.get('sites') or ['indeed'])[0],
                    'datePosted': '2026-12-08',
                    'description': 'A fake job for testing.',
                    'salaryMin': 60000 if i == 1 else None,
                    'salaryMax': 80000 if i == 1 else None,
                    'salaryCurrency': 'EUR' if i == 1 else None,
                    'salaryInterval': 'yearly' if i == 1 else None,
                    'jobType': 'fulltime',
                    'isRemote': i % 2 == 0,
                }
                for i in range(1, 4)
            ]
            return self._json({'status': 'ok', 'results': results, 'total': len(results)})
        if port == 8084 and self.path == '/fill-form':
            return self._json({
                'screenshot': PNG_1PX,
                'title': 'Fake application form',
                'url': body.get('url'),
                'filled': [{'label': 'First name', 'field': 'first_name', 'value': 'Kyle', 'type': 'text'}],
                'skipped': [{'label': 'Why us?', 'type': 'textarea', 'required': True}],
                'actions': {'dismissedCookies': False, 'clickedApply': True, 'applyButtonText': 'Apply', 'navigatedTo': None},
                'timeMs': int(DELAY * 1000),
            })
        if port == 8084 and self.path == '/probe':
            return self._json({'results': [{'url': u, 'status': 'loaded'} for u in body.get('urls', [])]})
        if port == 8084:
            return self._json({'success': True, 'result': {'status': 'applied'}, 'status': 'applied'})
        self._json({'error': f'not faked: {self.path}'}, 404)


for port in (8084, 8085, 8086):
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
print(f'fake services on 8084, 8085 and 8086, delay {DELAY}s', flush=True)
while True:
    time.sleep(3600)
