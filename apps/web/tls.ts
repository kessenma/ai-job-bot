import fs from 'node:fs'
import path from 'node:path'
import { createHash, X509Certificate } from 'node:crypto'
import { isIP } from 'node:net'

/**
 * Self-signed HTTPS for servers reached by IP address.
 *
 * The certificate is made once with openssl and kept in DATA_DIR/tls, so its pin stays the same
 * across deploys. Phones trust it through the pin in the pairing link (SHA-256 of the certificate,
 * base64url), not through a certificate authority. Delete the folder to make a new one; paired
 * phones then need a new pairing link.
 */

export interface TlsFiles {
  cert: string
  key: string
  /** base64url SHA-256 of the certificate's DER bytes. */
  pin: string
}

export function certificatePin(certPem: string): string {
  return createHash('sha256').update(new X509Certificate(certPem).raw).digest('base64url')
}

export function tlsDir(dataDir: string): string {
  return path.join(dataDir, 'tls')
}

/** Reads the pin of an existing certificate, or null when HTTPS isn't set up. */
export function readPin(dataDir: string): string | null {
  const certPath = path.join(tlsDir(dataDir), 'cert.pem')
  if (!fs.existsSync(certPath)) return null
  return certificatePin(fs.readFileSync(certPath, 'utf8'))
}

/** Returns the certificate and key, making them first if needed. `hosts` go in subjectAltName. */
export function ensureCertificate(dataDir: string, hosts: string[]): TlsFiles {
  const dir = tlsDir(dataDir)
  const certPath = path.join(dir, 'cert.pem')
  const keyPath = path.join(dir, 'key.pem')
  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    const names = [...new Set(['localhost', '127.0.0.1', ...hosts.filter(Boolean)])]
    const san = names.map((name) => (isIP(name) ? `IP:${name}` : `DNS:${name}`)).join(',')
    const result = Bun.spawnSync([
      'openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
      '-sha256', '-days', '3650', '-nodes', '-keyout', keyPath, '-out', certPath,
      '-subj', '/CN=Job Bot', '-addext', `subjectAltName=${san}`,
    ])
    if (result.exitCode !== 0) {
      throw new Error(`Could not make a TLS certificate: ${result.stderr.toString().trim()}`)
    }
    fs.chmodSync(keyPath, 0o600)
  }
  const cert = fs.readFileSync(certPath, 'utf8')
  return { cert, key: fs.readFileSync(keyPath, 'utf8'), pin: certificatePin(cert) }
}

/** The link a phone pastes into the app to pair with this server. */
export function pairingLink(serverUrl: string, code: string, pin: string): string {
  const params = new URLSearchParams({ server: serverUrl, code, pin })
  return `jobbot://pair?${params.toString()}`
}
