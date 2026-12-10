import type { Interview } from './contacts'
import { call } from './rpc'

export type InterviewStage = 'screen' | 'technical' | 'take_home' | 'team' | 'final' | 'trial_day' | 'other'
export type InterviewFormat = 'video' | 'phone' | 'onsite'
export type InterviewOutcome = 'passed' | 'rejected' | 'withdrew'

export const STAGES: { id: InterviewStage; label: string }[] = [
  { id: 'screen', label: 'Screening call' },
  { id: 'technical', label: 'Technical interview' },
  { id: 'take_home', label: 'Take-home task' },
  { id: 'team', label: 'Team interview' },
  { id: 'final', label: 'Final interview' },
  { id: 'trial_day', label: 'Trial day' },
  { id: 'other', label: 'Other' },
]

export const stageLabel = (stage: string) => STAGES.find(s => s.id === stage)?.label ?? 'Interview'

export interface InterviewInput {
  jobId: number
  stage: InterviewStage
  startsAt?: string | null
  durationMin?: number | null
  format?: InterviewFormat | null
  locationOrLink?: string | null
  prepNotes?: string | null
}

export type UpcomingInterview = Interview & { role: string | null; company: string }

export const addInterview = (input: InterviewInput) => call<Interview>('addInterview', input)
export const updateInterview = (id: number, patch: Partial<Omit<InterviewInput, 'jobId'>> & { cancelled?: boolean }) => call<{ success: boolean }>('updateInterview', { id, ...patch })
export const setInterviewOutcome = (id: number, outcome: InterviewOutcome, notes?: string) => call<{ success: boolean }>('setInterviewOutcome', { id, outcome, notes })
export const getUpcomingInterviews = () => call<{ upcoming: UpcomingInterview[]; awaitingOutcome: UpcomingInterview[] }>('getUpcomingInterviews')
export const getInterviewCalendar = (id: number) => call<{ googleCalendarUrl: string | null; ics: string | null }>('getInterviewCalendar', { id })
