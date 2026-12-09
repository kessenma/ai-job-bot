# Testing the phone app

## What was checked (Dec 2026)

- iOS simulator, debug and release builds: Connect screen, all five tabs, job detail. Screens were opened with a temporary `initialRouteName`, because the simulator can't be tapped from this Mac's automation.
- In-app harness tests (`apps/mobile/src/__tests__/api.harness.ts`): Keychain round trip, sign-in, wrong password, a server function, a background search task, and a revoked token signing the app out.
- Mobile API end to end (`scripts/mobile-e2e/`): device tokens, the allowlist, background tasks, search → add → dry run → approve → submit against fake JobSpy and Playwright services.
- Production Docker image of the web app: all 139 server functions refuse callers who aren't signed in, except the three sign-in functions (`prod_guard_check.py`).
- Signed App Store build: archive and export with the API key give a `.ipa` signed for App Store Connect (`apps/mobile/scripts/testflight.sh --no-upload`).
- Pairing link over pinned HTTPS (`scripts/mobile-e2e/e2e_pairing.py`, 9 checks): wrong pin refused, one-time code, code isn't a session, pin survives a restart. Simulator: paired against a local HTTPS image; a wrong pin shows "certificate doesn't match".
- Android: debug build compiles. **Not run on an emulator or phone yet.**

## Not checked yet

- Real taps, scrolling and pull-to-refresh on a device.
- Google Sheets sync and Gmail scan with a real Google account (the server side is unchanged web code).
- A real application against a live job board.
- Switching or deleting an LLM model from the phone.

## Run the checks

Web dev server with a throwaway data dir:

```sh
cd apps/web
APP_PASSWORD=test-pass-123 DATA_DIR=/tmp/ajb-data bun --bun vite dev --port 3010 --host 127.0.0.1
```

Then:

```sh
python3 scripts/mobile-e2e/fake_services.py &       # fake JobSpy :8085, Playwright :8084
python3 scripts/mobile-e2e/e2e_mobile_api.py         # sign-in, guard, allowlist
python3 scripts/mobile-e2e/e2e_tasks.py              # search -> apply flow (needs an apply profile saved in the web app)
```

Pairing over pinned HTTPS (production image with HTTPS_PORT):

```sh
docker run -d --name ajb-web-check -p 127.0.0.1:3020:3000 -p 3443:3443 \
  -e APP_PASSWORD=test-pass-123 -e DATA_DIR=/app/data -e HTTPS_PORT=3443 -e PUBLIC_HOST=127.0.0.1 ajb-web-check
python3 scripts/mobile-e2e/e2e_pairing.py
```

Server-function guard on a production image:

```sh
docker build -f apps/web/Dockerfile --target runner -t ajb-web-check .
docker run -d --name ajb-web-check -p 127.0.0.1:3020:3000 -e APP_PASSWORD=test-pass-123 -e DATA_DIR=/app/data ajb-web-check
python3 scripts/mobile-e2e/prod_guard_check.py
```

In-app tests on a simulator (web dev server on 3010 must be running):

```sh
cd apps/mobile
bunx nitro-ui test --platform ios --device <simulator UDID>
```

## Checklist for a TestFlight build

1. Paste a pairing link (Settings → Signed-in phones → Pair a phone, or `docker exec <web> bun apps/web/pair.ts <ip>`). Settings → Server should say "Paired (pinned certificate)".
2. Jobs: list loads, filters work, a job opens, "Open posting" opens Safari.
3. Search: a search finishes and "Add" puts the job in Jobs.
4. Job → "Dry run application": finishes and shows up in Apply with screenshots.
5. Apply: approve and submit one; reject one.
6. Sheets: sync. Settings → Scan email: runs.
7. Settings → AI models: status loads.
8. Web → Settings → Signed-in devices: the phone is listed; revoking it signs the phone out.
