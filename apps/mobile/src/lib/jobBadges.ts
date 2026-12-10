import type { BadgeTone } from '../ui/Badge'
import { BLUE_CARD_MIN_EUR } from './prefs'

export interface BadgeFields {
  salaryMin?: number | null
  salaryMax?: number | null
  salaryCurrency?: string | null
  salaryInterval?: string | null
  employmentType?: 'permanent' | 'fixed_term' | null
  fixedTermMonths?: number | null
  homeOffice?: 'yes' | 'no' | 'hybrid' | null
  adLanguage?: 'de' | 'en' | null
  agency?: boolean
  isRemote?: boolean | null
}

const SYMBOL: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF ' }

function money(value: number, currency: string, yearly: boolean): string {
  const symbol = SYMBOL[currency] ?? `${currency} `
  if (yearly && value >= 1000) return `${symbol}${Math.round(value / 1000)}k`
  return `${symbol}${Math.round(value).toLocaleString()}`
}

/** "€70–75k", "€4,500/mo", or null when the ad gives no salary. */
export function salaryLabel(f: BadgeFields): string | null {
  const min = f.salaryMin ?? null
  const max = f.salaryMax ?? null
  if (min == null && max == null) return null
  const currency = f.salaryCurrency ?? 'EUR'
  const yearly = !f.salaryInterval || f.salaryInterval === 'yearly'
  const suffix = yearly ? '' : f.salaryInterval === 'monthly' ? '/mo' : f.salaryInterval === 'hourly' ? '/h' : ''
  if (min != null && max != null && min !== max) {
    const lo = money(min, currency, yearly).replace(/k$/, '')
    return `${yearly ? lo : money(min, currency, yearly)}–${money(max, currency, yearly).replace(SYMBOL[currency] ?? '', '')}${suffix}`
  }
  return `${money((min ?? max)!, currency, yearly)}${suffix}`
}

/** Blue Card check: only for yearly euro salaries. */
export function blueCard(f: BadgeFields): 'yes' | 'maybe' | 'no' | null {
  if ((f.salaryCurrency ?? 'EUR') !== 'EUR' || (f.salaryInterval && f.salaryInterval !== 'yearly')) return null
  const min = f.salaryMin ?? null
  const max = f.salaryMax ?? min
  if (min == null && max == null) return null
  if ((min ?? max)! >= BLUE_CARD_MIN_EUR) return 'yes'
  if (max != null && max >= BLUE_CARD_MIN_EUR) return 'maybe'
  return 'no'
}

export function jobBadges(f: BadgeFields, opts: { blueCardCheck: boolean }): { label: string; tone: BadgeTone }[] {
  const out: { label: string; tone: BadgeTone }[] = []
  const pay = salaryLabel(f)
  if (pay) out.push({ label: pay, tone: 'good' })
  if (opts.blueCardCheck) {
    const bc = blueCard(f)
    if (bc === 'yes') out.push({ label: 'Blue Card ✓', tone: 'good' })
    else if (bc === 'maybe') out.push({ label: 'Blue Card?', tone: 'warn' })
    else if (bc === 'no') out.push({ label: 'Below Blue Card', tone: 'warn' })
  }
  if (f.employmentType === 'permanent') out.push({ label: 'Permanent', tone: 'neutral' })
  if (f.employmentType === 'fixed_term') out.push({ label: f.fixedTermMonths ? `Fixed-term ${f.fixedTermMonths} mo` : 'Fixed-term', tone: 'warn' })
  if (f.isRemote || f.homeOffice === 'yes') out.push({ label: 'Remote', tone: 'info' })
  else if (f.homeOffice === 'hybrid') out.push({ label: 'Home office', tone: 'info' })
  if (f.agency) out.push({ label: 'Agency', tone: 'warn' })
  if (f.adLanguage) out.push({ label: f.adLanguage === 'de' ? 'German ad' : 'English ad', tone: 'neutral' })
  return out
}
