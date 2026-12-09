#!/usr/bin/env python3
"""Fake JobSpy (8085) and Playwright (8084) services for local end-to-end checks.

Both answer after a delay so the app's background tasks outlive the HTTP request that started them.
"""
import json, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DELAY = float(sys.argv[1]) if len(sys.argv) > 1 else 3.0
PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='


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
        self._json({'status': 'ok'})

    def do_POST(self):
        length = int(self.headers.get('content-length') or 0)
        body = json.loads(self.rfile.read(length) or b'{}')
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


for port in (8084, 8085):
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
print(f'fake services on 8084 and 8085, delay {DELAY}s', flush=True)
while True:
    time.sleep(3600)
