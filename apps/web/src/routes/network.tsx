import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import type React from 'react'
import { ArrowSquareOut, Buildings, CalendarBlank, Eye, EyeSlash, UserCircle } from '@phosphor-icons/react'
import { requireAuth } from '#/lib/auth-guard.ts'
import { addCompany, checkCompanyNow, getWatchKeywords, listCompanies, setCompanyWatched, setWatchKeywords, updateCompany } from '#/lib/companies.api.ts'
import { getFollowUps, listContacts, saveContact, setFollowUp } from '#/lib/contacts.api.ts'
import { getInterviewCalendar, getUpcomingInterviews, setInterviewOutcome } from '#/lib/interviews.api.ts'
import { Input } from '#/components/ui/input.tsx'

// Companies, recruiters and interviews in the browser (docs/job-hunt-plan.md, phase 5).
// The phone app has the full flows; this page lists them and covers the common edits.

async function loadNetwork() {
  const [companies, contacts, followUps, interviews, keywords] = await Promise.all([
    listCompanies({ data: { filter: 'all' } }),
    listContacts({ data: {} }),
    getFollowUps(),
    getUpcomingInterviews(),
    getWatchKeywords(),
  ])
  return { companies, contacts, followUps, interviews, keywords }
}

export const Route = createFileRoute('/network')({
  beforeLoad: requireAuth,
  loader: loadNetwork,
  component: NetworkPage,
})

type Tab = 'companies' | 'people' | 'interviews'

const STAGES: Record<string, string> = {
  screen: 'Screening call',
  technical: 'Technical interview',
  take_home: 'Take-home task',
  team: 'Team interview',
  final: 'Final interview',
  trial_day: 'Trial day',
  other: 'Interview',
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '')

// Buttons in the site's own colours (the shadcn outline variant renders white on the dark theme).
function Btn({ variant = 'outline', href, className = '', ...props }: { variant?: 'default' | 'outline' | 'ghost'; size?: 'sm'; href?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { size: _size, ...rest } = props as typeof props & { size?: string }
  const look = {
    default: 'border-transparent bg-[var(--lagoon-deep)] text-white hover:opacity-90',
    outline: 'border-[var(--line)] text-[var(--sea-ink)] hover:bg-[var(--surface-strong)]',
    ghost: 'border-transparent text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)] hover:text-[var(--sea-ink)]',
  }[variant]
  const cls = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4 ${look} ${className}`
  if (href) {
    return (
      <a href={href} target={href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer" className={cls}>
        {rest.children}
      </a>
    )
  }
  return <button type="button" className={cls} {...rest} />
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="island-shell mb-6 rounded-2xl p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[var(--sea-ink)]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function NetworkPage() {
  const data: Data = Route.useLoaderData()
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('companies')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(label: string, work: () => Promise<unknown>) {
    setBusy(label)
    setError(null)
    try {
      await work()
      await router.invalidate()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const tabs: { id: Tab; label: string; icon: ReactNode; count?: number }[] = [
    { id: 'companies', label: 'Companies', icon: <Buildings className="h-4 w-4" />, count: data.companies.reduce((n, c) => n + c.newRoles, 0) },
    { id: 'people', label: 'People', icon: <UserCircle className="h-4 w-4" />, count: data.followUps.length },
    { id: 'interviews', label: 'Interviews', icon: <CalendarBlank className="h-4 w-4" />, count: data.interviews.upcoming.length + data.interviews.awaitingOutcome.length },
  ]

  return (
    <main className="page-wrap px-4 pb-32 pt-24">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-4 text-3xl font-bold text-[var(--sea-ink)]">Companies and people</h1>
        <div className="mb-6 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Btn key={t.id} variant={tab === t.id ? 'default' : 'outline'} onClick={() => setTab(t.id)}>
              {t.icon}
              {t.label}
              {t.count ? <span className="ml-1 rounded-full bg-[var(--lagoon)]/20 px-1.5 text-xs">{t.count}</span> : null}
            </Btn>
          ))}
        </div>
        {error ? <p className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-600">{error}</p> : null}
        {tab === 'companies' ? <CompaniesTab data={data} busy={busy} run={run} /> : null}
        {tab === 'people' ? <PeopleTab data={data} busy={busy} run={run} /> : null}
        {tab === 'interviews' ? <InterviewsTab data={data} busy={busy} run={run} /> : null}
      </div>
    </main>
  )
}

type Data = Awaited<ReturnType<typeof loadNetwork>>
type Run = (label: string, work: () => Promise<unknown>) => Promise<void>

function CompaniesTab({ data, busy, run }: { data: Data; busy: string | null; run: Run }) {
  const [input, setInput] = useState('')
  const [keywords, setKeywords] = useState(data.keywords.join(', '))
  const watched = data.companies.filter((c) => c.watched)
  const others = data.companies.filter((c) => !c.watched)
  return (
    <>
      <Section title="Add a company">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (input.trim()) run('add', async () => {
              await addCompany({ data: { input, watch: true } })
              setInput('')
            })
          }}
        >
          <Input className="min-w-64 flex-1" placeholder="Name, or careers page link (Personio, Greenhouse, Lever…)" value={input} onChange={(e) => setInput(e.target.value)} />
          <Btn type="submit" variant="default" disabled={busy === 'add'}>
            Add
          </Btn>
        </form>
        <p className="mt-2 text-sm text-[var(--sea-ink-soft)]">A careers page on a supported platform is watched right away.</p>
      </Section>

      <Section title={`Watching (${watched.length})`}>
        {watched.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {watched.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <div className="font-medium text-[var(--sea-ink)]">
                    {c.name} {c.newRoles ? <span className="ml-1 text-sm text-green-600">{c.newRoles} new</span> : null}
                  </div>
                  <div className={`text-sm ${c.lastCheckError ? 'text-amber-600' : 'text-[var(--sea-ink-soft)]'}`}>
                    {[c.platform, c.lastCheckError ? `Couldn't check: ${c.lastCheckError}` : `${c.openRoles} open`, c.lastCheckedAt ? `checked ${when(c.lastCheckedAt)}` : null].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="flex gap-1">
                  {c.careersUrl ? (
                    <Btn variant="ghost" size="sm" href={c.careersUrl}>
                      <ArrowSquareOut /> Open
                    </Btn>
                  ) : null}
                  <Btn variant="outline" size="sm" disabled={busy === `check${c.id}`} onClick={() => run(`check${c.id}`, () => checkCompanyNow({ data: { id: c.id } }))}>
                    Check now
                  </Btn>
                  <Btn variant="ghost" size="sm" onClick={() => run(`w${c.id}`, () => setCompanyWatched({ data: { id: c.id, watched: false } }))}>
                    <EyeSlash /> Stop
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--sea-ink-soft)]">Not watching any companies yet.</p>
        )}
      </Section>

      <Section title="Other companies and agencies">
        <ul className="divide-y divide-[var(--line)]">
          {others.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <div className="font-medium text-[var(--sea-ink)]">{c.name}</div>
                <div className="text-sm text-[var(--sea-ink-soft)]">
                  {[c.kind === 'agency' ? 'Agency' : c.platform ?? 'No careers page', c.trackedJobs ? `${c.trackedJobs} tracked` : null, c.contacts ? `${c.contacts} people` : null].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className="flex gap-1">
                {c.platform && c.kind !== 'agency' ? (
                  <Btn variant="outline" size="sm" onClick={() => run(`w${c.id}`, () => setCompanyWatched({ data: { id: c.id, watched: true } }))}>
                    <Eye /> Watch
                  </Btn>
                ) : null}
                <Btn variant="ghost" size="sm" onClick={() => run(`k${c.id}`, () => updateCompany({ data: { id: c.id, kind: c.kind === 'agency' ? 'employer' : 'agency' } }))}>
                  {c.kind === 'agency' ? 'Not an agency' : 'Agency'}
                </Btn>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Keywords for new openings">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run('kw', () => setWatchKeywords({ data: { keywords: keywords.split(',') } }))
          }}
        >
          <Input className="min-w-64 flex-1" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
          <Btn type="submit" disabled={busy === 'kw'}>
            Save
          </Btn>
        </form>
        <p className="mt-2 text-sm text-[var(--sea-ink-soft)]">An opening at a watched company counts as new when its title contains one of these.</p>
      </Section>
    </>
  )
}

function PeopleTab({ data, busy, run }: { data: Data; busy: string | null; run: Run }) {
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [link, setLink] = useState('')
  return (
    <>
      {data.followUps.length ? (
        <Section title="Follow up">
          <ul className="divide-y divide-[var(--line)]">
            {data.followUps.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-2">
                <span className="text-[var(--sea-ink)]">
                  {f.name}
                  {f.companyName ? ` (${f.companyName})` : ''} · {day(f.followUpAt)}
                </span>
                <Btn variant="ghost" size="sm" onClick={() => run(`f${f.id}`, () => setFollowUp({ data: { contactId: f.id, at: null } }))}>
                  Done
                </Btn>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Add a recruiter">
        <form
          className="grid gap-2 sm:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) run('contact', async () => {
              await saveContact({
                data: {
                  name,
                  companyName: company || null,
                  role: 'agency_recruiter',
                  linkedinUrl: /linkedin\./i.test(link) ? link : null,
                  xingUrl: /xing\./i.test(link) ? link : null,
                },
              })
              setName('')
              setCompany('')
              setLink('')
            })
          }}
        >
          <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="Agency" value={company} onChange={(e) => setCompany(e.target.value)} />
          <Input placeholder="LinkedIn or Xing link" value={link} onChange={(e) => setLink(e.target.value)} />
          <Btn type="submit" variant="default" disabled={busy === 'contact'}>
            Add
          </Btn>
        </form>
        <p className="mt-2 text-sm text-[var(--sea-ink-soft)]">Log the roles they pitch from the phone app (Jobs → A recruiter reached out).</p>
      </Section>

      <Section title={`People (${data.contacts.length})`}>
        <ul className="divide-y divide-[var(--line)]">
          {data.contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <div className="font-medium text-[var(--sea-ink)]">{c.name}</div>
                <div className="text-sm text-[var(--sea-ink-soft)]">
                  {[c.companyName, c.lastContactAt ? `last contact ${day(c.lastContactAt)}` : null, c.followUpAt ? `follow up ${day(c.followUpAt)}` : null].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className="flex gap-1">
                {c.linkedinUrl ? (
                  <Btn variant="ghost" size="sm" href={c.linkedinUrl}>
                    LinkedIn
                  </Btn>
                ) : null}
                {c.xingUrl ? (
                  <Btn variant="ghost" size="sm" href={c.xingUrl}>
                    Xing
                  </Btn>
                ) : null}
                {c.email ? (
                  <Btn variant="ghost" size="sm" href={`mailto:${c.email}`}>
                    Email
                  </Btn>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}

function InterviewsTab({ data, busy, run }: { data: Data; busy: string | null; run: Run }) {
  async function download(id: number) {
    const { ics } = await getInterviewCalendar({ data: { id } })
    if (!ics) return
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `interview-${id}.ics`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <>
      {data.interviews.awaitingOutcome.length ? (
        <Section title="How did it go?">
          <ul className="divide-y divide-[var(--line)]">
            {data.interviews.awaitingOutcome.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-[var(--sea-ink)]">
                  {i.company} · {STAGES[i.stage] ?? 'Interview'} · {when(i.startsAt)}
                </span>
                <div className="flex gap-1">
                  {(['passed', 'rejected', 'withdrew'] as const).map((o) => (
                    <Btn key={o} variant="outline" size="sm" disabled={busy === `o${i.id}`} onClick={() => run(`o${i.id}`, () => setInterviewOutcome({ data: { id: i.id, outcome: o } }))}>
                      {o === 'passed' ? 'Passed' : o === 'rejected' ? 'Rejected' : 'Withdrew'}
                    </Btn>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section title="Upcoming">
        {data.interviews.upcoming.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {data.interviews.upcoming.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <div className="font-medium text-[var(--sea-ink)]">
                    {when(i.startsAt)} · {i.company}
                  </div>
                  <div className="text-sm text-[var(--sea-ink-soft)]">
                    {[STAGES[i.stage] ?? 'Interview', i.format, i.role, i.locationOrLink].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <Btn variant="outline" size="sm" onClick={() => download(i.id)}>
                  <CalendarBlank /> .ics
                </Btn>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--sea-ink-soft)]">No interviews in the next two weeks. Add them on a job in the phone app.</p>
        )}
      </Section>
    </>
  )
}
