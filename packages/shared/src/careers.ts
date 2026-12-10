// Careers pages on applicant tracking systems that publish their open jobs without a key.

export type WatchPlatform =
  | 'greenhouse'
  | 'lever'
  | 'ashby'
  | 'personio'
  | 'recruitee'
  | 'smartrecruiters'
  | 'workable'
  | 'teamtailor'

export interface CareersBoard {
  platform: WatchPlatform
  /** Board id at the platform, e.g. the "acme" in acme.jobs.personio.de. */
  slug: string
  /** EU data region (Greenhouse and Lever run separate EU hosts). */
  eu?: boolean
}

export const WATCH_PLATFORM_LABELS: Record<WatchPlatform, string> = {
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  personio: 'Personio',
  recruitee: 'Recruitee',
  smartrecruiters: 'SmartRecruiters',
  workable: 'Workable',
  teamtailor: 'Teamtailor',
}

const SLUG = '([a-z0-9][a-z0-9._-]*)'

const PATTERNS: [RegExp, WatchPlatform, boolean?][] = [
  [new RegExp(`^(?:job-)?boards\\.eu\\.greenhouse\\.io/(?:embed/job_board\\?for=)?${SLUG}`), 'greenhouse', true],
  [new RegExp(`^(?:job-)?boards\\.greenhouse\\.io/(?:embed/job_board\\?for=)?${SLUG}`), 'greenhouse'],
  [new RegExp(`^jobs\\.eu\\.lever\\.co/${SLUG}`), 'lever', true],
  [new RegExp(`^jobs\\.lever\\.co/${SLUG}`), 'lever'],
  [new RegExp(`^jobs\\.ashbyhq\\.com/${SLUG}`), 'ashby'],
  [new RegExp(`^${SLUG}\\.jobs\\.personio\\.(?:de|com)`), 'personio'],
  [new RegExp(`^${SLUG}\\.recruitee\\.com`), 'recruitee'],
  [new RegExp(`^(?:jobs|careers)\\.smartrecruiters\\.com/${SLUG}`), 'smartrecruiters'],
  [new RegExp(`^apply\\.workable\\.com/${SLUG}`), 'workable'],
  [new RegExp(`^${SLUG}\\.teamtailor\\.com`), 'teamtailor'],
]

const NOT_SLUGS = new Set(['www', 'jobs', 'api', 'app', 'careers', 'embed', 'v1', 'j', 'o'])

/** Recognises a careers page or job ad URL on a supported platform. */
export function parseCareersUrl(url: string): CareersBoard | null {
  let rest: string
  try {
    const u = new URL(url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`)
    rest = `${u.host.toLowerCase().replace(/^www\./, '')}${u.pathname}${u.search}`.toLowerCase()
  } catch {
    return null
  }
  for (const [pattern, platform, eu] of PATTERNS) {
    const m = rest.match(pattern)
    const slug = m?.[1]?.replace(/[._-]+$/, '')
    if (slug && !NOT_SLUGS.has(slug)) return eu ? { platform, slug, eu: true } : { platform, slug }
  }
  return null
}

/** The public careers page for a board. */
export function careersPageUrl(board: CareersBoard): string {
  switch (board.platform) {
    case 'greenhouse': return `https://${board.eu ? 'job-boards.eu' : 'job-boards'}.greenhouse.io/${board.slug}`
    case 'lever': return `https://jobs.${board.eu ? 'eu.' : ''}lever.co/${board.slug}`
    case 'ashby': return `https://jobs.ashbyhq.com/${board.slug}`
    case 'personio': return `https://${board.slug}.jobs.personio.de`
    case 'recruitee': return `https://${board.slug}.recruitee.com`
    case 'smartrecruiters': return `https://jobs.smartrecruiters.com/${board.slug}`
    case 'workable': return `https://apply.workable.com/${board.slug}`
    case 'teamtailor': return `https://${board.slug}.teamtailor.com/jobs`
  }
}

/** A readable company name from a board slug: "go-e-labs" -> "Go E Labs". */
export function nameFromSlug(slug: string): string {
  return slug
    .split(/[-_.]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
