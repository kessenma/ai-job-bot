// Run with: bun test packages/shared
// @ts-ignore bun:test types are only installed where bun runs the tests
import { describe, expect, test } from 'bun:test'
import { careersPageUrl, nameFromSlug, parseCareersUrl } from './careers.ts'

describe('parseCareersUrl', () => {
  const cases: [string, ReturnType<typeof parseCareersUrl>][] = [
    ['https://boards.greenhouse.io/n26', { platform: 'greenhouse', slug: 'n26' }],
    ['https://job-boards.greenhouse.io/n26/jobs/123?gh_src=x', { platform: 'greenhouse', slug: 'n26' }],
    ['https://job-boards.eu.greenhouse.io/celonis/jobs/1', { platform: 'greenhouse', slug: 'celonis', eu: true }],
    ['https://boards.greenhouse.io/embed/job_board?for=acme', { platform: 'greenhouse', slug: 'acme' }],
    ['jobs.lever.co/spotify/abc-123', { platform: 'lever', slug: 'spotify' }],
    ['https://jobs.eu.lever.co/acme', { platform: 'lever', slug: 'acme', eu: true }],
    ['https://jobs.ashbyhq.com/Trade-Republic/abc', { platform: 'ashby', slug: 'trade-republic' }],
    ['https://go-e.jobs.personio.de/job/1003921?language=en', { platform: 'personio', slug: 'go-e' }],
    ['https://acme.jobs.personio.com', { platform: 'personio', slug: 'acme' }],
    ['https://acme.recruitee.com/o/react-native', { platform: 'recruitee', slug: 'acme' }],
    ['https://jobs.smartrecruiters.com/Bosch/7438', { platform: 'smartrecruiters', slug: 'bosch' }],
    ['https://apply.workable.com/acme-gmbh/j/ABC/', { platform: 'workable', slug: 'acme-gmbh' }],
    ['https://acme.teamtailor.com/jobs/1-dev', { platform: 'teamtailor', slug: 'acme' }],
    ['https://www.acme.de/karriere', null],
    ['https://www.linkedin.com/jobs/view/1', null],
    ['not a url at all', null],
  ]
  for (const [url, board] of cases) test(url, () => expect(parseCareersUrl(url)).toEqual(board))
})

test('careersPageUrl round-trips', () => {
  for (const url of ['https://acme.jobs.personio.de', 'https://jobs.lever.co/acme', 'https://job-boards.eu.greenhouse.io/acme']) {
    expect(careersPageUrl(parseCareersUrl(url)!)).toBe(url)
  }
})

test('nameFromSlug', () => {
  expect(nameFromSlug('go-e-labs')).toBe('Go E Labs')
  expect(nameFromSlug('n26')).toBe('N26')
})
