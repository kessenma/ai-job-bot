import { createServerFn } from '@tanstack/react-start'
import type { InterviewInput, InterviewOutcome } from './interviews.server.ts'

// Interviews (docs/job-hunt-plan.md, phase 4).

export const addInterview = createServerFn({ method: 'POST' })
  .inputValidator((data: InterviewInput) => data)
  .handler(async ({ data }) => (await import('./interviews.server.ts')).addInterview(data))

export const updateInterview = createServerFn({ method: 'POST' })
  .inputValidator((data: Partial<Omit<InterviewInput, 'jobId'>> & { id: number; cancelled?: boolean }) => data)
  .handler(async ({ data }) => {
    const { id, ...patch } = data
    await (await import('./interviews.server.ts')).updateInterview(id, patch)
    return { success: true }
  })

export const setInterviewOutcome = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number; outcome: Exclude<InterviewOutcome, 'pending' | 'cancelled'>; notes?: string | null }) => data)
  .handler(async ({ data }) => {
    await (await import('./interviews.server.ts')).setInterviewOutcome(data.id, data.outcome, data.notes)
    return { success: true }
  })

export const getUpcomingInterviews = createServerFn({ method: 'GET' }).handler(async () =>
  (await import('./interviews.server.ts')).getUpcomingInterviews(),
)

export const getInterviewCalendar = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => (await import('./interviews.server.ts')).getInterviewCalendar(data.id))
