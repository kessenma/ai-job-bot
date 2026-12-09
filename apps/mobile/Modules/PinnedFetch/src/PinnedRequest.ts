export type PinnedMethod = 'GET' | 'POST' | 'DELETE'

export interface PinnedRequest {
  url: string
  method: PinnedMethod
  /** JSON request body, or an empty string for none. Sent with Content-Type: application/json. */
  body: string
  /** Bearer token, or an empty string for none. */
  token: string
  /** base64url SHA-256 of the server certificate (DER). The connection fails unless it matches. */
  pin: string
  timeoutSeconds: number
}

export interface PinnedResponse {
  status: number
  body: string
}
