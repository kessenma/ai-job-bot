import { call } from './rpc'

export interface GmailStatus {
  configured: boolean
  authenticated: boolean
  savedEmailCount: number
}

export interface ScanResult {
  company: string
  emails: { subject: string; classification: string }[]
  suggestedStatus: string | null
}

export async function getGmailStatus(): Promise<GmailStatus> {
  const status = await call<{ configured: boolean; connected: boolean; savedEmailCount: number }>('getGmailStatus')
  return { configured: status.configured, authenticated: status.connected, savedEmailCount: status.savedEmailCount }
}

/** Scans Gmail for each company, one at a time like the web app does. */
export async function scanEmails(companies: string[], onProgress?: (done: number) => void): Promise<ScanResult[]> {
  const results: ScanResult[] = []
  for (const company of companies) {
    results.push(await call<ScanResult>('scanOneCompany', { company }))
    onProgress?.(results.length)
  }
  return results
}

export async function disconnectGoogle(): Promise<void> {
  await call('disconnectGmailAccount')
}
