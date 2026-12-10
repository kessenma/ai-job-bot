import { db, schema } from '@job-app-bot/db'
import { and, asc, eq, gte, lt } from 'drizzle-orm'
import { addEvent } from './contacts.server.ts'

// Interviews per job (docs/job-hunt-plan.md, phase 4). Times are stored as ISO strings in UTC;
// the phone shows them in its own time zone.

export type InterviewStage = 'screen' | 'technical' | 'take_home' | 'team' | 'final' | 'trial_day' | 'other'
export type InterviewFormat = 'video' | 'phone' | 'onsite'
export type InterviewOutcome = 'pending' | 'passed' | 'rejected' | 'withdrew' | 'cancelled'

export const STAGE_LABELS: Record<InterviewStage, string> = {
  screen: 'Screening call',
  technical: 'Technical interview',
  take_home: 'Take-home task',
  team: 'Team interview',
  final: 'Final interview',
  trial_day: 'Trial day',
  other: 'Interview',
}

export interface InterviewInput {
  jobId: number
  stage: InterviewStage
  startsAt?: string | null
  durationMin?: number | null
  format?: InterviewFormat | null
  locationOrLink?: string | null
  contactIds?: number[] | null
  prepNotes?: string | null
}

const now = () => new Date().toISOString()

function describe(i: { stage: string; format?: string | null; durationMin?: number | null }): string {
  return [STAGE_LABELS[i.stage as InterviewStage] ?? 'Interview', i.format, i.durationMin ? `${i.durationMin} min` : null].filter(Boolean).join(', ')
}

function validTime(value: string | null | undefined): string | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) throw new Error('That date and time could not be read.')
  return d.toISOString()
}

export async function addInterview(input: InterviewInput) {
  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, input.jobId)).limit(1)
  if (!job) throw new Error('Job not found')
  const stamp = now()
  const [row] = await db
    .insert(schema.interviews)
    .values({
      jobId: input.jobId,
      stage: input.stage,
      startsAt: validTime(input.startsAt),
      durationMin: input.durationMin ?? null,
      format: input.format ?? null,
      locationOrLink: input.locationOrLink?.trim() || null,
      contactIds: input.contactIds?.length ? JSON.stringify(input.contactIds) : null,
      prepNotes: input.prepNotes?.trim() || null,
      createdAt: stamp,
      updatedAt: stamp,
    })
    .returning()
  await addEvent(input.jobId, 'interview', `${describe(input)} scheduled`, { contactId: input.contactIds?.[0] ?? job.contactId, at: stamp })
  if (!/offer|rejected|withdrawn/i.test(job.applicationStatus ?? '')) {
    await db.update(schema.jobs).set({ applicationStatus: 'Interviewing', respondedAt: job.respondedAt ?? stamp, updatedAt: stamp }).where(eq(schema.jobs.id, input.jobId))
  }
  return row!
}

export async function updateInterview(id: number, patch: Partial<Omit<InterviewInput, 'jobId'>> & { cancelled?: boolean }) {
  const [current] = await db.select().from(schema.interviews).where(eq(schema.interviews.id, id)).limit(1)
  if (!current) throw new Error('Interview not found')
  const set: Partial<typeof schema.interviews.$inferInsert> = { updatedAt: now() }
  if (patch.stage) set.stage = patch.stage
  if (patch.startsAt !== undefined) set.startsAt = validTime(patch.startsAt)
  if (patch.durationMin !== undefined) set.durationMin = patch.durationMin
  if (patch.format !== undefined) set.format = patch.format
  if (patch.locationOrLink !== undefined) set.locationOrLink = patch.locationOrLink?.trim() || null
  if (patch.prepNotes !== undefined) set.prepNotes = patch.prepNotes?.trim() || null
  if (patch.contactIds !== undefined) set.contactIds = patch.contactIds?.length ? JSON.stringify(patch.contactIds) : null
  if (patch.cancelled) set.outcome = 'cancelled'
  await db.update(schema.interviews).set(set).where(eq(schema.interviews.id, id))
  if (patch.cancelled) {
    await addEvent(current.jobId, 'interview', `${describe(current)} cancelled`)
  } else if (set.startsAt !== undefined && set.startsAt !== current.startsAt) {
    await addEvent(current.jobId, 'interview', `${describe({ ...current, ...set } as typeof current)} moved`)
  }
}

export async function setInterviewOutcome(id: number, outcome: Exclude<InterviewOutcome, 'pending' | 'cancelled'>, notes?: string | null) {
  const [current] = await db.select().from(schema.interviews).where(eq(schema.interviews.id, id)).limit(1)
  if (!current) throw new Error('Interview not found')
  const stamp = now()
  await db.update(schema.interviews).set({ outcome, outcomeNotes: notes?.trim() || null, updatedAt: stamp }).where(eq(schema.interviews.id, id))
  const label = STAGE_LABELS[current.stage as InterviewStage] ?? 'Interview'
  if (outcome === 'rejected') {
    await db.update(schema.jobs).set({ applicationStatus: 'Rejected', respondedAt: stamp, updatedAt: stamp }).where(eq(schema.jobs.id, current.jobId))
    await addEvent(current.jobId, 'rejection', `Rejected after the ${label.toLowerCase()}${notes?.trim() ? `: ${notes.trim()}` : ''}`)
  } else if (outcome === 'withdrew') {
    await db.update(schema.jobs).set({ applicationStatus: 'Withdrawn', updatedAt: stamp }).where(eq(schema.jobs.id, current.jobId))
    await addEvent(current.jobId, 'status', `Withdrew after the ${label.toLowerCase()}${notes?.trim() ? `: ${notes.trim()}` : ''}`)
  } else {
    await addEvent(current.jobId, 'interview', `Passed the ${label.toLowerCase()}${notes?.trim() ? `: ${notes.trim()}` : ''}`)
  }
}

/** Interviews in the next 14 days, and past ones still waiting for an outcome. */
export async function getUpcomingInterviews() {
  const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const until = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
  const rows = await db
    .select({ interview: schema.interviews, role: schema.jobs.role, company: schema.jobs.company })
    .from(schema.interviews)
    .innerJoin(schema.jobs, eq(schema.jobs.id, schema.interviews.jobId))
    .where(and(eq(schema.interviews.outcome, 'pending'), gte(schema.interviews.startsAt, from), lt(schema.interviews.startsAt, until)))
    .orderBy(asc(schema.interviews.startsAt))
  const cutoff = Date.now()
  const list = rows.map((r) => ({ ...r.interview, role: r.role, company: r.company }))
  return {
    upcoming: list.filter((i) => Date.parse(i.startsAt!) + (i.durationMin ?? 60) * 60_000 > cutoff),
    awaitingOutcome: list.filter((i) => Date.parse(i.startsAt!) + (i.durationMin ?? 60) * 60_000 <= cutoff),
  }
}

/** A Google Calendar "new event" link for an interview (no sign-in to this server needed). */
export function calendarLink(i: { stage: string; startsAt: string | null; durationMin: number | null; format: string | null; locationOrLink: string | null; prepNotes: string | null }, job: { role: string | null; company: string }): string | null {
  if (!i.startsAt) return null
  const start = new Date(i.startsAt)
  const end = new Date(start.getTime() + (i.durationMin ?? 60) * 60_000)
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${STAGE_LABELS[i.stage as InterviewStage] ?? 'Interview'}: ${job.role ?? 'role'} at ${job.company}`,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: [i.format ? `Format: ${i.format}` : null, i.prepNotes].filter(Boolean).join('\n'),
    location: i.locationOrLink ?? '',
  })
  return `https://calendar.google.com/calendar/render?${p}`
}

/** The same interview as an iCalendar file. */
export function interviewIcs(i: { id: number; stage: string; startsAt: string | null; durationMin: number | null; locationOrLink: string | null; prepNotes: string | null }, job: { role: string | null; company: string }): string | null {
  if (!i.startsAt) return null
  const start = new Date(i.startsAt)
  const end = new Date(start.getTime() + (i.durationMin ?? 60) * 60_000)
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Job Bot//Interviews//EN',
    'BEGIN:VEVENT',
    `UID:interview-${i.id}@job-bot`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(`${STAGE_LABELS[i.stage as InterviewStage] ?? 'Interview'}: ${job.role ?? 'role'} at ${job.company}`)}`,
    i.locationOrLink ? `LOCATION:${esc(i.locationOrLink)}` : null,
    i.prepNotes ? `DESCRIPTION:${esc(i.prepNotes)}` : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

export async function getInterviewCalendar(id: number) {
  const [row] = await db
    .select({ interview: schema.interviews, role: schema.jobs.role, company: schema.jobs.company })
    .from(schema.interviews)
    .innerJoin(schema.jobs, eq(schema.jobs.id, schema.interviews.jobId))
    .where(eq(schema.interviews.id, id))
    .limit(1)
  if (!row) throw new Error('Interview not found')
  return { googleCalendarUrl: calendarLink(row.interview, row), ics: interviewIcs(row.interview, row) }
}
