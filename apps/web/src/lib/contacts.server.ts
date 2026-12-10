import { db, schema } from '@job-app-bot/db'
import { and, asc, desc, eq, inArray, isNotNull, lte, ne, or } from 'drizzle-orm'
import { cleanJobTitle } from '@job-app-bot/shared/companies'
import { findOrCreateCompany } from './companies.server.ts'

// Recruiters and other people, recruiter pitches with undisclosed clients, and each job's timeline
// (docs/job-hunt-plan.md, phase 3).

export type ContactRole = 'agency_recruiter' | 'inhouse_recruiter' | 'hiring_manager' | 'other'
export type EventType = 'saved' | 'outreach' | 'applied' | 'interview' | 'offer' | 'rejection' | 'note' | 'email' | 'client_revealed' | 'merged' | 'status'

const now = () => new Date().toISOString()

export async function addEvent(jobId: number, type: EventType, notes: string | null, opts: { contactId?: number | null; at?: string; source?: 'manual' | 'gmail' | 'system' } = {}) {
  await db.insert(schema.jobEvents).values({ jobId, type, notes, contactId: opts.contactId ?? null, at: opts.at ?? now(), source: opts.source ?? 'manual' })
}

// --- Contacts ---

export interface ContactInput {
  name: string
  /** Agency or employer they work for, by name. */
  companyName?: string | null
  companyId?: number | null
  role?: ContactRole | null
  email?: string | null
  phone?: string | null
  linkedinUrl?: string | null
  xingUrl?: string | null
  notes?: string | null
}

async function companyFor(input: ContactInput): Promise<number | null> {
  if (input.companyId) return input.companyId
  if (!input.companyName?.trim()) return null
  return findOrCreateCompany(input.companyName, input.role === 'agency_recruiter' ? { kind: 'agency' } : {})
}

export async function saveContact(input: ContactInput & { id?: number }) {
  if (!input.name?.trim()) throw new Error('A contact needs a name.')
  const companyId = await companyFor(input)
  const values = {
    name: input.name.trim(),
    companyId,
    role: input.role ?? null,
    email: input.email?.trim() || null,
    phone: input.phone?.trim() || null,
    linkedinUrl: input.linkedinUrl?.trim() || null,
    xingUrl: input.xingUrl?.trim() || null,
    notes: input.notes?.trim() || null,
    updatedAt: now(),
  }
  if (input.id) {
    await db.update(schema.contacts).set(values).where(eq(schema.contacts.id, input.id))
    return { id: input.id }
  }
  const [row] = await db.insert(schema.contacts).values(values).returning({ id: schema.contacts.id })
  return { id: row!.id }
}

export async function listContacts(opts: { companyId?: number } = {}) {
  const rows = await db
    .select({ contact: schema.contacts, companyName: schema.companies.name, companyKind: schema.companies.kind })
    .from(schema.contacts)
    .leftJoin(schema.companies, eq(schema.companies.id, schema.contacts.companyId))
    .where(opts.companyId ? eq(schema.contacts.companyId, opts.companyId) : undefined)
    .orderBy(desc(schema.contacts.lastContactAt), asc(schema.contacts.name))
  return rows.map((r) => ({ ...r.contact, companyName: r.companyName, companyKind: r.companyKind }))
}

export async function getContact(id: number) {
  const [row] = await db
    .select({ contact: schema.contacts, companyName: schema.companies.name, companyKind: schema.companies.kind })
    .from(schema.contacts)
    .leftJoin(schema.companies, eq(schema.companies.id, schema.contacts.companyId))
    .where(eq(schema.contacts.id, id))
    .limit(1)
  if (!row) throw new Error('Contact not found')
  const jobIds = (await db.select({ jobId: schema.jobEvents.jobId }).from(schema.jobEvents).where(eq(schema.jobEvents.contactId, id))).map((r) => r.jobId)
  const jobs = await db
    .select({ id: schema.jobs.id, role: schema.jobs.role, company: schema.jobs.company, companyId: schema.jobs.companyId, clientHint: schema.jobs.clientHint, applicationStatus: schema.jobs.applicationStatus, createdAt: schema.jobs.createdAt })
    .from(schema.jobs)
    .where(or(eq(schema.jobs.contactId, id), jobIds.length ? inArray(schema.jobs.id, jobIds) : undefined))
    .orderBy(desc(schema.jobs.createdAt))
  return { contact: { ...row.contact, companyName: row.companyName, companyKind: row.companyKind }, jobs }
}

export async function setFollowUp(contactId: number, at: string | null) {
  await db.update(schema.contacts).set({ followUpAt: at, updatedAt: now() }).where(eq(schema.contacts.id, contactId))
}

/** People to get back to: follow-up date set, due within the next 3 days or overdue. */
export async function getFollowUps() {
  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
  const rows = await db
    .select({ contact: schema.contacts, companyName: schema.companies.name })
    .from(schema.contacts)
    .leftJoin(schema.companies, eq(schema.companies.id, schema.contacts.companyId))
    .where(and(isNotNull(schema.contacts.followUpAt), lte(schema.contacts.followUpAt, soon)))
    .orderBy(asc(schema.contacts.followUpAt))
  return rows.map((r) => ({ id: r.contact.id, name: r.contact.name, companyName: r.companyName, followUpAt: r.contact.followUpAt!, lastContactAt: r.contact.lastContactAt }))
}

// --- Recruiter pitches ---

export interface OutreachInput {
  contactId?: number | null
  contact?: ContactInput | null
  title: string
  location?: string | null
  remote?: boolean
  salaryMin?: number | null
  salaryMax?: number | null
  /** The employer, when the recruiter named it (or works there). */
  clientName?: string | null
  /** What the recruiter said about a client they didn't name. */
  clientHint?: string | null
  jobUrl?: string | null
  notes?: string | null
  /** Days from now to follow up with the contact. */
  followUpDays?: number | null
}

export async function logOutreach(input: OutreachInput) {
  if (!input.title?.trim()) throw new Error('What role did they pitch?')
  let contactId = input.contactId ?? null
  if (!contactId) {
    if (!input.contact?.name?.trim()) throw new Error('Who reached out?')
    contactId = (await saveContact({ role: 'agency_recruiter', ...input.contact })).id
  }
  const [contact] = await db.select().from(schema.contacts).where(eq(schema.contacts.id, contactId)).limit(1)
  if (!contact) throw new Error('Contact not found')
  const [employer] = contact.companyId ? await db.select().from(schema.companies).where(eq(schema.companies.id, contact.companyId)).limit(1) : []

  const agency = employer?.kind === 'agency' ? employer : null
  let companyId: number | null = null
  let company: string
  if (input.clientName?.trim()) {
    companyId = await findOrCreateCompany(input.clientName)
    company = input.clientName.trim()
  } else if (agency) {
    company = `Client of ${agency.name}`
  } else if (employer) {
    // An in-house recruiter pitches their own company.
    companyId = employer.id
    company = employer.name
  } else {
    company = `Client of ${contact.name}`
  }

  const stamp = now()
  const location = input.remote ? [input.location, 'remote'].filter(Boolean).join(', ') : (input.location ?? '')
  const [job] = await db
    .insert(schema.jobs)
    .values({
      company,
      companyId,
      viaCompanyId: agency?.id ?? null,
      contactId,
      clientHint: input.clientName?.trim() ? null : input.clientHint?.trim() || null,
      role: input.title.trim(),
      location,
      jobUrl: input.jobUrl?.trim() || null,
      salaryMin: input.salaryMin ?? null,
      salaryMax: input.salaryMax ?? null,
      salaryCurrency: input.salaryMin != null || input.salaryMax != null ? 'EUR' : null,
      date: stamp.slice(0, 10),
      source: 'recruiter',
      atsPlatform: 'unknown',
      activityStatus: 'New',
      applicationStatus: 'Recruiter pitch',
      recruiterEmail: contact.email,
      recruiterPhone: contact.phone,
      recruiterLinkedin: contact.linkedinUrl,
      createdAt: stamp,
      updatedAt: stamp,
    })
    .returning({ id: schema.jobs.id })
  await addEvent(job!.id, 'outreach', input.notes?.trim() || `${contact.name}${agency ? ` (${agency.name})` : ''} pitched this role`, { contactId, at: stamp })
  const followUpAt = input.followUpDays ? new Date(Date.now() + input.followUpDays * 24 * 60 * 60 * 1000).toISOString() : contact.followUpAt
  await db.update(schema.contacts).set({ lastContactAt: stamp, followUpAt, updatedAt: stamp }).where(eq(schema.contacts.id, contactId))
  return { jobId: job!.id, contactId }
}

function titleWords(title: string): Set<string> {
  const stop = new Set(['senior', 'junior', 'lead', 'mid', 'level', 'm', 'w', 'd', 'f', 'x', 'and', 'und', 'the', 'for'])
  return new Set(cleanJobTitle(title).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !stop.has(w)))
}

export function similarTitles(a: string, b: string): boolean {
  const x = titleWords(a)
  const y = titleWords(b)
  if (!x.size || !y.size) return false
  const shared = [...x].filter((w) => y.has(w)).length
  return shared / Math.min(x.size, y.size) >= 0.6
}

/** The recruiter named the employer. Returns tracked jobs at that company that look like the same role. */
export async function revealClient(jobId: number, client: { companyId?: number | null; companyName?: string | null }) {
  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1)
  if (!job) throw new Error('Job not found')
  const companyId = client.companyId ?? (client.companyName?.trim() ? await findOrCreateCompany(client.companyName) : null)
  if (!companyId) throw new Error('Which company is it?')
  const [company] = await db.select().from(schema.companies).where(eq(schema.companies.id, companyId)).limit(1)
  await db.update(schema.jobs).set({ companyId, company: company!.name, updatedAt: now() }).where(eq(schema.jobs.id, jobId))
  await addEvent(jobId, 'client_revealed', `The client is ${company!.name}${job.clientHint ? ` (hint was: ${job.clientHint})` : ''}`, { contactId: job.contactId })
  const others = await db
    .select({ id: schema.jobs.id, role: schema.jobs.role, company: schema.jobs.company, applicationStatus: schema.jobs.applicationStatus, viaCompanyId: schema.jobs.viaCompanyId, contactId: schema.jobs.contactId })
    .from(schema.jobs)
    .where(and(eq(schema.jobs.companyId, companyId), ne(schema.jobs.id, jobId)))
  return { companyId, possibleDuplicates: others.filter((o) => similarTitles(o.role ?? '', job.role ?? '')) }
}

const JOB_REF_TABLES = [
  schema.scannedEmails,
  schema.screenshots,
  schema.formQuestions,
  schema.applyErrors,
  schema.applicationQueue,
  schema.generatedResumes,
  schema.jobEvents,
  schema.interviews,
] as const

/** Two records of the same role (e.g. two recruiters pitched it): keep one, move everything else onto it. */
export async function mergeJobs(keepId: number, dropId: number) {
  if (keepId === dropId) return
  const [keep] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, keepId)).limit(1)
  const [drop] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, dropId)).limit(1)
  if (!keep || !drop) throw new Error('Job not found')
  for (const table of JOB_REF_TABLES) {
    await db.update(table).set({ jobId: keepId } as never).where(eq((table as typeof schema.jobEvents).jobId, dropId))
  }
  // Fill gaps on the kept job from the other one.
  const fill: Partial<typeof schema.jobs.$inferInsert> = { updatedAt: now() }
  for (const key of ['jobUrl', 'sourceUrl', 'location', 'contactId', 'viaCompanyId', 'salaryMin', 'salaryMax', 'salaryCurrency', 'employmentType', 'homeOffice', 'recruiterEmail', 'recruiterLinkedin', 'recruiterPhone'] as const) {
    if (keep[key] == null && drop[key] != null) (fill as Record<string, unknown>)[key] = drop[key]
  }
  await db.update(schema.jobs).set(fill).where(eq(schema.jobs.id, keepId))
  const via = drop.viaCompanyId ? (await db.select({ name: schema.companies.name }).from(schema.companies).where(eq(schema.companies.id, drop.viaCompanyId)).limit(1))[0]?.name : null
  await addEvent(keepId, 'merged', `Merged with another record of this role${via ? ` (via ${via})` : ''}`, { contactId: drop.contactId, source: 'system' })
  await db.delete(schema.jobs).where(eq(schema.jobs.id, dropId))
}

// --- Job detail and timeline ---

const STATUS_EVENTS: Record<string, { status: string; event: EventType; stamp?: 'appliedAt' | 'respondedAt' }> = {
  applied: { status: 'Applied', event: 'applied', stamp: 'appliedAt' },
  interviewing: { status: 'Interviewing', event: 'status', stamp: 'respondedAt' },
  offer: { status: 'Offer', event: 'offer', stamp: 'respondedAt' },
  rejected: { status: 'Rejected', event: 'rejection', stamp: 'respondedAt' },
  withdrawn: { status: 'Withdrawn', event: 'status' },
}

export async function setJobStatus(jobId: number, status: keyof typeof STATUS_EVENTS, notes?: string | null) {
  const s = STATUS_EVENTS[status]
  if (!s) throw new Error(`Unknown status: ${status}`)
  const stamp = now()
  await db.update(schema.jobs).set({ applicationStatus: s.status, updatedAt: stamp, ...(s.stamp ? { [s.stamp]: stamp } : {}) }).where(eq(schema.jobs.id, jobId))
  await addEvent(jobId, s.event, notes?.trim() || s.status, { at: stamp })
}

export async function getJobDetail(jobId: number) {
  const { loadJobs } = await import('./jobs.server.ts')
  const job = (await loadJobs()).find((j) => j.id === jobId)
  if (!job) throw new Error('Job not found')
  const pick = async (id: number | null | undefined) =>
    id ? ((await db.select({ id: schema.companies.id, name: schema.companies.name, kind: schema.companies.kind, watched: schema.companies.watched }).from(schema.companies).where(eq(schema.companies.id, id)).limit(1))[0] ?? null) : null
  const contact = job.contactId ? ((await db.select().from(schema.contacts).where(eq(schema.contacts.id, job.contactId)).limit(1))[0] ?? null) : null
  const events = await db
    .select({ event: schema.jobEvents, contactName: schema.contacts.name })
    .from(schema.jobEvents)
    .leftJoin(schema.contacts, eq(schema.contacts.id, schema.jobEvents.contactId))
    .where(eq(schema.jobEvents.jobId, jobId))
    .orderBy(desc(schema.jobEvents.at), desc(schema.jobEvents.id))
  const interviews = await db.select().from(schema.interviews).where(eq(schema.interviews.jobId, jobId)).orderBy(asc(schema.interviews.startsAt))
  return {
    job,
    company: await pick(job.companyId),
    via: await pick(job.viaCompanyId),
    contact,
    interviews,
    timeline: events.map((e) => ({ ...e.event, contactName: e.contactName })),
  }
}

