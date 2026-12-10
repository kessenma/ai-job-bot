import type { CareersBoard, WatchPlatform } from '@job-app-bot/shared/careers'
import type { FeedPosting } from './feeds.ts'
import { htmlToText } from './util.ts'

// Public job feeds of applicant tracking systems (no key). Endpoints: docs/job-sources.md.
// ATS_FEED_BASE_URL (tests) replaces every host with <base>/<platform>/<slug>.
const TEST_BASE = process.env.ATS_FEED_BASE_URL
const MAX_POSTINGS = 500

function feedUrl(board: CareersBoard): string {
  if (TEST_BASE) return `${TEST_BASE}/${board.platform}/${board.slug}`
  const s = encodeURIComponent(board.slug)
  switch (board.platform) {
    case 'greenhouse': return `https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`
    case 'lever': return `https://api.${board.eu ? 'eu.' : ''}lever.co/v0/postings/${s}?mode=json`
    case 'ashby': return `https://api.ashbyhq.com/posting-api/job-board/${s}?includeCompensation=true`
    case 'personio': return `https://${s}.jobs.personio.de/xml?language=en`
    case 'recruitee': return `https://${s}.recruitee.com/api/offers/`
    case 'smartrecruiters': return `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=100`
    case 'workable': return `https://apply.workable.com/api/v1/widget/accounts/${s}`
    case 'teamtailor': return `https://${s}.teamtailor.com/jobs.rss`
  }
}

async function get(url: string, kind: 'json' | 'text'): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { Accept: kind === 'json' ? 'application/json' : '*/*' } })
  if (res.status === 404) throw new Error('Careers page not found. Check the link.')
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return kind === 'json' ? res.json() : res.text()
}

const iso = (v: string | number | null | undefined) => {
  if (v == null || v === '') return null
  const d = new Date(typeof v === 'number' ? v : v.replace(' UTC', 'Z').replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

const decodeXml = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim()
const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))
  return m ? decodeXml(m[1]!) : null
}
const permanence = (s: string | null | undefined) =>
  !s ? null : /permanent|unbefristet|full.?time|fulltime/i.test(s) ? 'permanent' : /temporary|fixed|befristet|contract|intern/i.test(s) ? 'fixed_term' : null

type Parser = (body: unknown, board: CareersBoard) => FeedPosting[]

const parsers: Record<WatchPlatform, { kind: 'json' | 'text'; parse: Parser }> = {
  greenhouse: {
    kind: 'json',
    parse: (body) =>
      ((body as { jobs?: { id: number; title: string; location?: { name?: string }; absolute_url: string; content?: string; first_published?: string; updated_at?: string }[] }).jobs ?? []).map((j) => ({
        externalId: String(j.id),
        title: j.title,
        company: null,
        location: j.location?.name ?? null,
        remote: /remote/i.test(j.location?.name ?? '') || null,
        url: j.absolute_url,
        applyUrl: j.absolute_url,
        description: htmlToText(decodeXml(j.content ?? '')),
        postedAt: iso(j.first_published ?? j.updated_at),
      })),
  },
  lever: {
    kind: 'json',
    parse: (body) =>
      (body as { id: string; text: string; categories?: { location?: string; commitment?: string }; workplaceType?: string; hostedUrl: string; applyUrl?: string; descriptionPlain?: string; createdAt?: number }[]).map((j) => ({
        externalId: j.id,
        title: j.text,
        company: null,
        location: j.categories?.location ?? null,
        remote: j.workplaceType === 'remote' || null,
        url: j.hostedUrl,
        applyUrl: j.applyUrl ?? j.hostedUrl,
        description: j.descriptionPlain ?? null,
        employmentType: permanence(j.categories?.commitment),
        postedAt: iso(j.createdAt),
      })),
  },
  ashby: {
    kind: 'json',
    parse: (body) =>
      ((body as { jobs?: { id: string; title: string; location?: string; isRemote?: boolean; jobUrl: string; applyUrl?: string; descriptionPlain?: string; employmentType?: string; publishedAt?: string; isListed?: boolean }[] }).jobs ?? [])
        .filter((j) => j.isListed !== false)
        .map((j) => ({
          externalId: j.id,
          title: j.title,
          company: null,
          location: j.location ?? null,
          remote: j.isRemote ?? null,
          url: j.jobUrl,
          applyUrl: j.applyUrl ?? j.jobUrl,
          description: j.descriptionPlain ?? null,
          employmentType: permanence(j.employmentType),
          postedAt: iso(j.publishedAt),
        })),
  },
  personio: {
    kind: 'text',
    parse: (body, board) =>
      [...String(body).matchAll(/<position>([\s\S]*?)<\/position>/g)].map((m) => {
        const xml = m[1]!
        const id = tag(xml, 'id') ?? ''
        const descriptions = [...xml.matchAll(/<value>([\s\S]*?)<\/value>/g)].map((v) => decodeXml(v[1]!)).join('\n')
        const url = tag(xml, 'applyUrl') ?? `https://${board.slug}.jobs.personio.de/job/${id}`
        return {
          externalId: id,
          title: tag(xml, 'name') ?? 'Untitled',
          company: tag(xml, 'subcompany'),
          location: tag(xml, 'office'),
          remote: null,
          url,
          applyUrl: url,
          description: htmlToText(descriptions),
          employmentType: permanence(tag(xml, 'employmentType')),
          postedAt: iso(tag(xml, 'createdAt')),
        }
      }),
  },
  recruitee: {
    kind: 'json',
    parse: (body) =>
      ((body as { offers?: { id: number; title: string; location?: string; remote?: boolean; careers_url: string; careers_apply_url?: string; description?: string; requirements?: string; employment_type_code?: string; published_at?: string; created_at?: string }[] }).offers ?? []).map((j) => ({
        externalId: String(j.id),
        title: j.title,
        company: null,
        location: j.location ?? null,
        remote: j.remote ?? null,
        url: j.careers_url,
        applyUrl: j.careers_apply_url ?? j.careers_url,
        description: htmlToText(`${j.description ?? ''}\n${j.requirements ?? ''}`),
        employmentType: permanence(j.employment_type_code),
        postedAt: iso(j.published_at ?? j.created_at),
      })),
  },
  smartrecruiters: {
    kind: 'json',
    parse: (body, board) =>
      ((body as { content?: { id: string; name: string; location?: { fullLocation?: string; city?: string; remote?: boolean }; typeOfEmployment?: { id?: string }; releasedDate?: string }[] }).content ?? []).map((j) => ({
        externalId: j.id,
        title: j.name,
        company: null,
        location: j.location?.fullLocation?.replace(/,\s*,/g, ',') ?? j.location?.city ?? null,
        remote: j.location?.remote ?? null,
        url: `https://jobs.smartrecruiters.com/${board.slug}/${j.id}`,
        applyUrl: `https://jobs.smartrecruiters.com/${board.slug}/${j.id}`,
        description: null,
        employmentType: permanence(j.typeOfEmployment?.id),
        postedAt: iso(j.releasedDate),
      })),
  },
  workable: {
    kind: 'json',
    parse: (body) =>
      ((body as { jobs?: { shortcode: string; title: string; city?: string; country?: string; telecommuting?: boolean; url: string; application_url?: string; employment_type?: string; published_on?: string }[] }).jobs ?? []).map((j) => ({
        externalId: j.shortcode,
        title: j.title,
        company: null,
        location: [j.city, j.country].filter(Boolean).join(', ') || null,
        remote: j.telecommuting ?? null,
        url: j.url,
        applyUrl: j.application_url ?? j.url,
        description: null,
        employmentType: permanence(j.employment_type),
        postedAt: iso(j.published_on),
      })),
  },
  teamtailor: {
    kind: 'text',
    parse: (body) =>
      [...String(body).matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
        const xml = m[1]!
        const link = tag(xml, 'link') ?? ''
        return {
          externalId: tag(xml, 'guid') ?? link,
          title: tag(xml, 'title') ?? 'Untitled',
          company: null,
          location: tag(xml, 'tt:location') ?? tag(xml, 'location'),
          remote: null,
          url: link,
          applyUrl: link,
          description: htmlToText(tag(xml, 'description')),
          postedAt: iso(tag(xml, 'pubDate')),
        }
      }),
  },
}

/** Current open postings of one company's careers board. */
export async function fetchBoard(board: CareersBoard): Promise<FeedPosting[]> {
  const parser = parsers[board.platform]
  let postings = parser.parse(await get(feedUrl(board), parser.kind), board)
  if (board.platform === 'smartrecruiters' && !TEST_BASE) {
    // Paged at 100; big employers list thousands, so stop at MAX_POSTINGS.
    for (let offset = 100; postings.length === offset && offset < MAX_POSTINGS; offset += 100) {
      postings = postings.concat(parser.parse(await get(`${feedUrl(board)}&offset=${offset}`, 'json'), board))
    }
  }
  return postings.slice(0, MAX_POSTINGS)
}
