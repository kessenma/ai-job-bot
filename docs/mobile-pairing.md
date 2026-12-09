# Pairing the phone with a server that has no domain

A server reached by IP address can't get a normal HTTPS certificate, and plain HTTP would send the
password and token in the clear. Instead the web app makes its own certificate, and the phone learns
that certificate from a pairing link. This is the same idea as PocketDev's pairing code, plus a
certificate pin so the connection is encrypted and checked without Tailscale or a domain.

## How it works

1. With `HTTPS_PORT` set (3443 in `docker-compose.web.yml`), `apps/web/server.ts` also serves HTTPS
   with a self-signed certificate. `apps/web/tls.ts` makes it once with openssl and keeps it in
   `DATA_DIR/tls`, so it survives deploys.
2. A pairing link holds the server address, a one-time code and the certificate pin
   (base64url SHA-256 of the certificate):

   ```
   jobbot://pair?server=https%3A%2F%2F203.0.113.5%3A3443&code=…&pin=…
   ```

   Make one in the web app (Settings → Signed-in phones → Pair a phone) or on the server:

   ```sh
   docker exec <web container> bun apps/web/pair.ts <public IP>
   ```

   The code works once, for 15 minutes. It is stored hashed in `auth_sessions` (kind `pairing`)
   and is never accepted as a session.
3. In the app, "Paste pairing link" sends the code to `POST /api/mobile/pair` through
   `Modules/PinnedFetch`, which only completes the TLS handshake when the certificate matches the
   pin. The server answers with a device token. The app keeps the address, token and pin in the
   Keychain and sends every later request through PinnedFetch.

Servers with a real domain and certificate can still use password sign-in.

## Things to know

- **Browsers** on `https://<ip>:3443` show a certificate warning once, because no authority signed
  the certificate. That's expected.
- **New certificate means new pairing.** Deleting `DATA_DIR/tls` (or the data volume) makes a new
  certificate, and paired phones then refuse the server until they get a new link.
- **Who can see the link:** the code is single-use and short-lived, so sending it over a chat app
  is fine. Anyone who uses it first gets a device token; revoke unknown phones in Settings.
- **Google sign-in** (Sheets, Gmail) still needs a domain: Google doesn't accept IP addresses as
  OAuth redirect URLs.
- **iOS App Transport Security** checks every HTTPS certificate against the system trust store
  before the app sees it, and its exceptions can't name IP addresses. So `Info.plist` sets
  `NSAllowsArbitraryLoads`, and PinnedFetch makes the trust decision itself. Without it, pairing
  works on `localhost` but fails on a public IP with "A TLS error caused the secure connection to
  fail" (-9802). `NSAllowsLocalNetworking` must not be set next to it: iOS then ignores
  `NSAllowsArbitraryLoads`. Plain `http://` to a remote server is therefore possible, and the
  Connect screen warns before sending a password that way.
- Port 3000 (plain HTTP) is bound to `127.0.0.1` in compose, for Traefik and SSH tunnels only.
