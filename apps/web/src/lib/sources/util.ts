import { cleanJobTitle, companyNameKey } from '@job-app-bot/shared/companies'
import type { JobSpyResult } from '#/lib/types.ts'

/** HTML from feeds to plain text with paragraph breaks. */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null
  const text = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|ul|ol)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text || null
}

const GERMAN_WORDS = /\b(und|wir|sie|für|mit|der|die|das|deine?|ihre?|unser(?:e|en)?|entwickler|aufgaben|kenntnisse|erfahrung|bieten|suchen|stellenangebot|arbeitszeit|vollzeit|gehalt)\b/gi
const ENGLISH_WORDS = /\b(and|we|you|your|our|with|the|for|developer|experience|skills|team|role|responsibilities|requirements|benefits)\b/gi

/** Rough language of an ad, from its title and text. */
export function detectAdLanguage(...parts: (string | null | undefined)[]): 'de' | 'en' | null {
  const text = parts.filter(Boolean).join(' ').slice(0, 4000)
  if (!text.trim()) return null
  const de = text.match(GERMAN_WORDS)?.length ?? 0
  const en = text.match(ENGLISH_WORDS)?.length ?? 0
  if (de === 0 && en === 0) return null
  return de > en ? 'de' : 'en'
}

/** Search terms to send to German sources: "React Native Developer" also as "React Native Entwickler". */
export function termVariants(term: string): string[] {
  const t = term.trim()
  const out = [t]
  if (/\bdeveloper\b/i.test(t)) out.push(t.replace(/\bdeveloper\b/i, 'Entwickler'))
  else if (/\bentwickler(in)?\b/i.test(t)) out.push(t.replace(/\bentwickler(in)?\b/i, 'Developer'))
  return out
}

/** Lowercase host and path without tracking parameters or trailing slash. */
export function canonicalUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|ref$|source$|src$|trk|gh_src|lever-source|campaign)/i.test(key)) u.searchParams.delete(key)
    }
    const path = u.pathname.replace(/\/+$/, '')
    const query = u.searchParams.toString()
    return `${u.host.toLowerCase().replace(/^www\./, '')}${path}${query ? `?${query}` : ''}`
  } catch {
    return url.trim().toLowerCase()
  }
}

function cityOf(location: string): string {
  return (location.split(/[,(/]/)[0] ?? '').trim().toLowerCase()
}

function sameJobKey(r: JobSpyResult): string {
  return `${companyNameKey(r.company)}|${cleanJobTitle(r.title).toLowerCase()}|${cityOf(r.location)}`
}

/**
 * Merges results that are the same job on several sources. Keeps the one with a direct apply link
 * (not an aggregator page) and the longest description, and lists the others in alsoOn.
 */
export function dedupeResults(results: JobSpyResult[]): JobSpyResult[] {
  const kept: JobSpyResult[] = []
  const byUrl = new Map<string, JobSpyResult>()
  const byKey = new Map<string, JobSpyResult>()
  for (const r of results) {
    const url = canonicalUrl(r.applyUrl || r.jobUrl)
    const key = sameJobKey(r)
    const match = (url && byUrl.get(url)) || byKey.get(key)
    if (!match) {
      kept.push(r)
      if (url) byUrl.set(url, r)
      byKey.set(key, r)
      continue
    }
    const label = r.source ?? r.site
    if (label !== (match.source ?? match.site)) {
      match.alsoOn = [...new Set([...(match.alsoOn ?? []), label])]
    }
    if ((r.description?.length ?? 0) > (match.description?.length ?? 0)) match.description = r.description
    if (match.salaryMin == null && r.salaryMin != null) {
      match.salaryMin = r.salaryMin
      match.salaryMax = r.salaryMax
      match.salaryCurrency = r.salaryCurrency
      match.salaryInterval = r.salaryInterval
    }
    if (url) byUrl.set(url, match)
  }
  return kept
}
