import { createServerFn } from '@tanstack/react-start'
import type { ContactInput, OutreachInput } from './contacts.server.ts'

// Recruiters, pitches with undisclosed clients, follow-ups and job timelines (docs/job-hunt-plan.md, phase 3).

export const listContacts = createServerFn({ method: 'POST' })
  .inputValidator((data: { companyId?: number } | undefined) => data ?? {})
  .handler(async ({ data }) => (await import('./contacts.server.ts')).listContacts(data))

export const getContact = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => (await import('./contacts.server.ts')).getContact(data.id))

export const saveContact = createServerFn({ method: 'POST' })
  .inputValidator((data: ContactInput & { id?: number }) => data)
  .handler(async ({ data }) => (await import('./contacts.server.ts')).saveContact(data))

export const setFollowUp = createServerFn({ method: 'POST' })
  .inputValidator((data: { contactId: number; at: string | null }) => data)
  .handler(async ({ data }) => {
    await (await import('./contacts.server.ts')).setFollowUp(data.contactId, data.at)
    return { success: true }
  })

export const getFollowUps = createServerFn({ method: 'GET' }).handler(async () => (await import('./contacts.server.ts')).getFollowUps())

export const logOutreach = createServerFn({ method: 'POST' })
  .inputValidator((data: OutreachInput) => data)
  .handler(async ({ data }) => (await import('./contacts.server.ts')).logOutreach(data))

export const revealClient = createServerFn({ method: 'POST' })
  .inputValidator((data: { jobId: number; companyId?: number | null; companyName?: string | null }) => data)
  .handler(async ({ data }) => (await import('./contacts.server.ts')).revealClient(data.jobId, data))

export const mergeJobs = createServerFn({ method: 'POST' })
  .inputValidator((data: { keepId: number; dropId: number }) => data)
  .handler(async ({ data }) => {
    await (await import('./contacts.server.ts')).mergeJobs(data.keepId, data.dropId)
    return { success: true }
  })

export const setJobStatus = createServerFn({ method: 'POST' })
  .inputValidator((data: { jobId: number; status: 'applied' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn'; notes?: string | null }) => data)
  .handler(async ({ data }) => {
    await (await import('./contacts.server.ts')).setJobStatus(data.jobId, data.status, data.notes)
    return { success: true }
  })

export const addJobNote = createServerFn({ method: 'POST' })
  .inputValidator((data: { jobId: number; notes: string }) => data)
  .handler(async ({ data }) => {
    if (!data.notes.trim()) throw new Error('The note is empty.')
    await (await import('./contacts.server.ts')).addEvent(data.jobId, 'note', data.notes.trim())
    return { success: true }
  })

export const getJobDetail = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => (await import('./contacts.server.ts')).getJobDetail(data.id))
