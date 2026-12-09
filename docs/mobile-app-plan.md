# Mobile app plan

## Goal

Run job searches and applications from my phone. The app is a NitroUI iOS app that I install through TestFlight for my own use. Android is nice to have.

## Where things stand (Dec 2026)

- `apps/react-native` is a bare React Native 0.81 app with five screens: Jobs, Sheets, Email scan, Settings and a setup wizard. Branch `fix/ios-build` gets it building and running on the iOS simulator again.
- The RN app talks to `apps/server`, a small Bun REST API. The app hardcodes `http://localhost:3001`, so it only works when the server runs on the same machine. The server was last changed in March (`db5953a`).
- The real backend is now `apps/web` (TanStack Start). It has about 19 `*.api.ts` server-function files that cover pipeline, auto-apply, JobSpy, scoring, queue, resume and cover letters. `apps/server` covers a small, older subset of that.
- Only `apps/web` is deployed (`docker-compose.web.yml` on Coolify). Playwright, LLM and JobSpy have their own compose files.
- The server has 8 GB of RAM. `docker-compose.llm.yml` reserves 4 GB for the LLM and allows up to 10 GB.

## Outcome we want

- A NitroUI app in `apps/mobile` that replaces `apps/react-native`.
- The app signs in to my deployed server over HTTPS and shows the same jobs and data as the web app.
- From the phone I can start a search, review matches, queue applications and see how they went.
- A TestFlight build on my phone.

## Non-goals

- A macOS app. On the Mac I use the web app in a browser.
- App Store release, other users, payments. See `docs/mobile-app-commercialization.md` for later.
- Running Playwright or the LLM on the phone. The phone is a remote control. The server does the work.
- Push notifications. The app polls for now.

## Findings that shape the plan

| # | Finding | Where | Consequence |
|---|---------|-------|-------------|
| F1 | NitroUI is not React Native. It has its own renderer, layout (`layout`/`style` props), navigation and Hermes runtime. JS runs on the UI thread. | nitro-ui.com/docs | This is a port, not an upgrade. React hooks, state and the `src/api/*` code carry over. JSX, styles and navigation get rewritten. |
| F2 | NitroUI is new: v0.1 shipped Dec 1, 2026, the starter pins 0.4.0, and 0.5.0 is out. | github.com/margelo/nitro-ui releases | Expect breaking changes. Pin exact versions and upgrade on purpose with `bun run nitro-ui upgrade`. |
| F3 | The starter builds and runs on this Mac (Xcode 27.2, iOS sim) in about 2 minutes. It has a native tab bar with Liquid Glass. | spike in scratch dir | Low setup risk on iOS. |
| F4 | NitroUI's dev server defaults to port 8081, which PocketDev's Metro already uses. The app then shows "Dev Server Error -1011". | `nitro-ui-bundler/src/config.ts` | Set `NITRO_DEV_SERVER_URL=http://localhost:8096` in the scripts. Launch the sim app with `-NitroUIDevServerURL http://localhost:8096`. |
| F5 | NitroUI has no `Alert`, `ActivityIndicator`, `Switch`, `Modal` or pinch gesture. It has View, Text, TextInput, Image (incl. SVG), ScrollView, List (with pull-to-refresh), tap/pan/long-press gestures, animations, stack/tab/split navigation, `Linking`, `fetch`, MMKV. | `nitro-ui-renderer` and `nitro-ui-core` exports | The app uses Alert 17×, ActivityIndicator 10×, Modal 3×, Linking 8×. Alert and a spinner need a small local Nitro module (or a JS fallback). Modal becomes a modal stack screen. |
| F6 | `phosphor-react-native` needs `react-native-svg`, which won't run on NitroUI. NitroUI imports `.svg` files as images. | `MainTabNavigator.tsx`, `SetupWizardScreen.tsx` | Copy the ~9 icons we use as `.svg` assets. Tabs can use SF Symbols on iOS. |
| F7 | The NitroUI starter is a Bun project with its own `workspaces: ["Modules/*"]`. The repo root is a pnpm workspace with `apps/*`. | starter `package.json`, `pnpm-workspace.yaml` | It's not yet known whether `apps/mobile` can live inside the pnpm workspace and still import `@job-app-bot/shared`. Phase 1 checks this first. |
| F8 | The setup wizard walks the user through creating Google OAuth credentials on the phone, with redirect `localhost:3000`. That can't work against a remote server. | `SetupWizardScreen.tsx`, `apps/server/src/routes/auth.ts` | Google setup stays on the web app. The phone only needs the server URL and a sign-in. |
| F9 | The web app has no JSON API for a phone. It uses TanStack server functions, which are made for its own pages. | `apps/web/src/lib/*.api.ts` | Phase 2 adds a small mobile API to `apps/web`. It reuses the existing `*.server.ts` code. |
| F10 | Long work (searches, Playwright applies) has to run in the background on the server, with the app polling for progress. | `docs/mobile-app-commercialization.md`, `apps/web/src/lib/queue.api.ts` | Phase 3 builds on the existing queue instead of holding requests open. |
| F11 | The bundle ID is `org.reactjs.native.example.JobAppBot`, the RN template default. | `ios/JobAppBot.xcodeproj` | Pick a real one in Phase 1 so TestFlight builds don't need another change later. |

## Decisions

- **D1 — New app in `apps/mobile`, then delete `apps/react-native`.** Keep the RN app until the NitroUI app matches it, so the two can be compared side by side. Rejected: converting in place, because there would be nothing working to compare against.
- **D2 — Port first, against the local `apps/server`.** Phase 1 changes the UI only. The API contract stays the same, so any regression is a UI bug.
- **D3 — Phone backend lives in `apps/web`, not `apps/server`.** It's one deployed process with one data volume, and no duplicate logic that drifts. Rejected: deploying `apps/server`. It's behind the web app, it would be a second Bun process on an 8 GB box, and the web and phone would see different features. `apps/server` is removed once the phone uses the web app's API.
- **D4 — Per-device token, stored in the iOS Keychain.** The app signs in once with the app password and gets a token it sends as `Authorization: Bearer`. The web settings page can revoke it. `nitro-mmkv` is unencrypted, so the token needs a small Keychain module.
- **D5 — Drop the macOS target** (Kyle, Dec 8).

## Phases

### Phase 1 — Port the app to NitroUI

Scaffold and conventions:
- [x] Run `bunx create-nitro-ui` into `apps/mobile` on the latest NitroUI, pinned exactly.
- [x] Decide how `apps/mobile` sits in the monorepo (F7). Try it inside the pnpm workspace first. If Bun and pnpm fight, exclude it from `pnpm-workspace.yaml` and import `packages/shared` by relative path. Write down what worked.
- [x] Dev server on port 8096 (F4): set `NITRO_DEV_SERVER_URL` in the `start`/`ios`/`android` scripts and document the launch argument.
- [x] Set the bundle ID and display name (Q1, Q2) in `ios/` and `android/`.

Shared pieces (`apps/mobile/src/ui/`):
- [x] Theme tokens from `apps/react-native/src/theme.tsx`, with light and dark via `useColorScheme`.
- [x] `Text`, `Button` (tap gesture with a pressed state), `Card`.
- [x] `Spinner` and `alert()` (F5): a local module from `bun run nitro-ui module`, wrapping `UIActivityIndicatorView`/`UIAlertController` and the Android equivalents.
- [x] Icons as `.svg` assets (F6). SF Symbols for iOS tabs.
- [x] Copy `src/api/*` as is. It only uses `fetch`.

Screens (one commit each, compared against the RN app with the same local server data):
- [x] Tabs: Jobs, Sheets, Email scan, Settings.
- [x] Jobs: `List` with pull-to-refresh and filters.
- [x] Sheets.
- [x] Email scan.
- [x] Settings, including the LLM model controls.
- [x] Setup wizard: dropped. The app signs in to the web app instead, and Google setup stays on the web.

Finish:
- [x] Run each flow on the iOS simulator. Android builds (`bun run android --build-only`) but has not been run on an emulator yet.
- [x] Delete `apps/react-native` (including `macos/`). Update the root `package.json` scripts and `CLAUDE.md`.

**Done when:** every screen and action in the RN app works in `apps/mobile` on the iOS simulator against `apps/server`, and `apps/react-native` is gone.

### Phase 2 — Reach the server from the phone

- [x] Add a mobile API to `apps/web`: `/api/mobile/*` server routes that reuse `*.server.ts`. Start with what the Phase 1 screens need.
- [x] Auth (D4): `POST /api/mobile/session` with the app password returns a device token. All `/api/mobile/*` routes require it. Add a "Signed-in devices" list with revoke to web settings.
- [x] Hardening: make every server function and API route check the caller's own session per request.
- [x] Add a Keychain module in `apps/mobile/Modules/` for the token.
- [x] App: first launch asks for the server URL and password, then remembers both. Replace the Google setup wizard with a short note to finish Google setup on the web (F8).
- [x] HTTPS on the Coolify domain. Release builds only allow plain HTTP on the local network (`NSAllowsLocalNetworking`); the production URL must be `https://`.
- [x] Remove `apps/server` and its routes once nothing calls it.

**Done when:** the app on the simulator signs in to the deployed server and shows the same jobs as the web app, and requests without a token get 401.

### Phase 3 — Search and apply from the phone

- [x] List which web features the phone needs (Q4). Default: pipeline/jobs with scores, start a search (JobSpy, LinkedIn), the auto-apply queue (add, skip, status), and apply errors.
- [x] Add a mobile API route for each, reusing the web app's server code.
- [x] Long work goes through the existing queue. The app starts it and polls for status (F10).
- [x] Add the screens. Jobs gets a detail screen (stack push) with "queue application" and "open posting".

**Done when:** from the simulator I can start a search, see new matches, queue one to apply and watch it finish, and the web app shows the same result.

### Phase 4 — Server capacity

Separate from the app work. It can run any time.
- [ ] Measure what runs on the 8 GB server today: services, memory peaks during a Playwright apply and an LLM call. **Not done: needs access to the server.**
- [ ] Pick one: keep everything there with a smaller LLM, run the LLM elsewhere (hosted API, or the Mac mini over Tailscale), or upgrade the server (Q3). **Waiting on the measurement.**
- [x] Set the memory limits in the compose files to match.

**Done when:** a search plus an apply plus a cover letter runs on the server without hitting swap or the OOM killer.

### Phase 5 — TestFlight

- [x] App icon, launch screen, privacy manifest, display name.
- [x] Release build (`bun run ios --build-only --release`), signing with my team.
- [x] Upload with `asc` and add myself as an internal tester. Internal TestFlight needs no App Review. App "Job Bot - Kessenma" (id 6845141368; "Job Bot" was taken), group `jobbot-internal` gets every build automatically. Next builds: `apps/mobile/scripts/testflight.sh`.

**Done when:** the app installs from TestFlight on my phone and Phase 3's flow works there.

## Open questions (each has a default)

| # | Question | Default |
|---|----------|---------|
| Q1 | Bundle ID? | `com.kessenma.jobbot` |
| Q2 | App name on the home screen? | "Job Bot" |
| Q3 | Where should the LLM run (Phase 4)? | Decide after measuring. Leaning toward a hosted API for cover letters, to free RAM. |
| Q4 | Which web features does the phone need (Phase 3)? | The list in Phase 3 |
| Q5 | Keep the Sheets and Email scan tabs? | Yes for Phase 1 (parity). Revisit in Phase 3. |
| Q6 | Android: build each phase, or iOS only until TestFlight? | Check that it builds each phase. Test properly after Phase 5. |
| Q7 | Merge `fix/ios-build` to main? | Yes. It keeps the RN reference app runnable during Phase 1. |

## Rules for agents working on this

- One phase per branch. Rebase on `main` before starting.
- Ports on this Mac: Metro (RN) 8095, NitroUI dev server 8096, `apps/server` 3001, web 3000. 8081/8082 belong to other projects.
- Use `sim-pick --for ai-job-bot` for simulators. Use `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` for Xcode builds.
- Before NitroUI work, run `bun run nitro-ui upgrade --json` and follow `apps/mobile/AGENTS.md` and its skills.
- Add new edge cases or findings to this doc in the same PR.

## Tracking

| Phase | Status |
|-------|--------|
| 1 — Port to NitroUI | done (iOS verified; Android builds, not run yet) |
| 2 — Reach the server | done |
| 3 — Search and apply | done |
| 4 — Server capacity | compose limits fixed; measuring needs server access |
| 5 — TestFlight | build 1.0.0 (1) on internal TestFlight |

**Next task:** merge PR #1 so the server has the mobile API, then go through the TestFlight checklist in `docs/mobile-app-testing.md`.

Testing notes: `docs/mobile-app-testing.md`.
