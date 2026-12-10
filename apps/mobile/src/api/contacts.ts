import type { JobLead } from '../lib/shared'
import type { Contact } from './companies'
import { call } from './rpc'

export type ContactRole = 'agency_recruiter' | 'inhouse_recruiter' | 'hiring_manager' | 'other'

export interface ContactInput {
  name: string
  companyName?: string | null
  companyId?: number | null
  role?: ContactRole | null
  email?: string | null
  phone?: string | null
  linkedinUrl?: string | null
  xingUrl?: string | null
  notes?: string | null
}

export type ContactWithCompany = Contact & { companyName: string | null; companyKind: string | null }

export interface TimelineEvent {
  id: number
  jobId: number
  contactId: number | null
  contactName: string | null
  type: string
  at: string
  notes: string | null
  source: string
}

export interface Interview {
  id: number
  jobId: number
  stage: string
  startsAt: string | null
  durationMin: number | null
  format: string | null
  locationOrLink: string | null
  contactIds: string | null
  prepNotes: string | null
  outcome: string
  outcomeNotes: string | null
}

export interface JobDetail {
  job: JobLead
  company: { id: number; name: string; kind: string; watched: boolean } | null
  via: { id: number; name: string; kind: string; watched: boolean } | null
  contact: Contact | null
  interviews: Interview[]
  timeline: TimelineEvent[]
}

export interface OutreachInput {
  contactId?: number | null
  contact?: ContactInput | null
  title: string
  location?: string | null
  remote?: boolean
  salaryMin?: number | null
  salaryMax?: number | null
  clientName?: string | null
  clientHint?: string | null
  jobUrl?: string | null
  notes?: string | null
  followUpDays?: number | null
}

export type JobStatus = 'applied' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn'

export const listContacts = (companyId?: number) => call<ContactWithCompany[]>('listContacts', companyId ? { companyId } : {})
export const getContact = (id: number) =>
  call<{ contact: ContactWithCompany; jobs: { id: number; role: string | null; company: string; companyId: number | null; clientHint: string | null; applicationStatus: string | null }[] }>('getContact', { id })
export const saveContact = (input: ContactInput & { id?: number }) => call<{ id: number }>('saveContact', input)
export const setFollowUp = (contactId: number, at: string | null) => call<{ success: boolean }>('setFollowUp', { contactId, at })
export const getFollowUps = () => call<{ id: number; name: string; companyName: string | null; followUpAt: string; lastContactAt: string | null }[]>('getFollowUps')
export const logOutreach = (input: OutreachInput) => call<{ jobId: number; contactId: number }>('logOutreach', input)
export const revealClient = (jobId: number, companyName: string) =>
  call<{ companyId: number; possibleDuplicates: { id: number; role: string | null; company: string; applicationStatus: string | null }[] }>('revealClient', { jobId, companyName })
export const mergeJobs = (keepId: number, dropId: number) => call<{ success: boolean }>('mergeJobs', { keepId, dropId })
export const setJobStatus = (jobId: number, status: JobStatus, notes?: string) => call<{ success: boolean }>('setJobStatus', { jobId, status, notes })
export const addJobNote = (jobId: number, notes: string) => call<{ success: boolean }>('addJobNote', { jobId, notes })
export const getJobDetail = (id: number) => call<JobDetail>('getJobDetail', { id })
