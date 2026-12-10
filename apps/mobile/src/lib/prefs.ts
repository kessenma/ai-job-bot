import { SecureStore } from 'app-securestore'

// Small on-device preferences. Stored next to the session; nothing here is secret.
const store = new SecureStore()

export interface Prefs {
  /** Show whether an ad's salary meets the EU Blue Card minimum. */
  blueCardCheck: boolean
}

const DEFAULTS: Prefs = { blueCardCheck: true }

export function loadPrefs(): Prefs {
  try {
    const raw = store.getItem('prefs')
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

export function savePrefs(prefs: Prefs) {
  store.setItem('prefs', JSON.stringify(prefs))
}

/**
 * EU Blue Card minimum gross yearly salary in 2026 for IT specialists, shortage occupations and recent
 * graduates (make-it-in-germany.com). The general minimum is €50,700. Updated every January.
 */
export const BLUE_CARD_MIN_EUR = 45934
