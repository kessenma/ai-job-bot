import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/SecureStore'

/** Small secrets (the server token) in the iOS Keychain / Android Keystore. */
@iOS({ language: 'swift', implementation: { className: 'HybridSecureStore' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridSecureStore' } })
export declare class SecureStore extends HybridObject {
  public constructor()
  getItem(key: string): string | undefined
  setItem(key: string, value: string): void
  removeItem(key: string): void
}
