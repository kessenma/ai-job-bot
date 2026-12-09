import { Android, iOS, type HybridObject } from 'nitro-core'
import type { PinnedRequest, PinnedResponse } from './PinnedRequest'

export * from '#nitro/PinnedFetch'

/**
 * HTTPS to a server with a self-signed certificate, trusted only when the certificate's SHA-256
 * matches the pin from the pairing link. The pin replaces the system trust store and hostname
 * check, so a server reached by IP address can still be verified.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridPinnedFetch' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridPinnedFetch' } })
export declare class PinnedFetch extends HybridObject {
  public constructor()
  request(request: PinnedRequest): Promise<PinnedResponse>
}
