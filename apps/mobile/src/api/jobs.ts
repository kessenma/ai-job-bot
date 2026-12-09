import type { JobLead } from '../lib/shared'
import { call } from './rpc'

export function getJobs(): Promise<JobLead[]> {
  return call<JobLead[]>('getJobs')
}
