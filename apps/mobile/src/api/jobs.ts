import { api } from './client'
import type { JobLead } from '../lib/shared'

export async function getJobs(): Promise<JobLead[]> {
  return api<JobLead[]>('/api/jobs')
}
