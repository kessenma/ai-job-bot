import { call, runTask } from './rpc'

export async function getSheetsStatus(): Promise<{ configured: boolean; authenticated: boolean; url: string | null }> {
  const status = await call<{ configured: boolean; authenticated: boolean; sheetUrl: string | null }>('getSheetsStatus')
  return { configured: status.configured, authenticated: status.authenticated, url: status.sheetUrl }
}

export async function setSheetsUrl(url: string): Promise<void> {
  await call('setSheetsUrl', { url })
}

export async function removeSheetsUrl(): Promise<void> {
  await call('removeSheetsUrl')
}

/** Imports jobs from the connected sheet on the server. */
export function syncSheets() {
  return runTask<{ imported: number; skipped: number; updated: number }>('importFromSheet')
}
