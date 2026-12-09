import { useState } from 'react'
import { Text } from 'nitro-ui-renderer'
import { getGmailStatus, scanEmails, type ScanResult } from '../api/gmail'
import { getJobs } from '../api/jobs'
import { Button, Card, Screen, alert, errorMessage, useTheme } from '../ui'

export function EmailScanScreen() {
  const theme = useTheme()
  const [scanning, setScanning] = useState(false)
  const [results, setResults] = useState<ScanResult[] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [notConnected, setNotConnected] = useState(false)

  async function handleScan() {
    setScanning(true)
    try {
      const status = await getGmailStatus()
      setNotConnected(!status.authenticated)
      if (!status.authenticated) {
        setResults(null)
        return
      }

      const jobs = await getJobs()
      const companies = [...new Set(jobs.map(job => job.company).filter(Boolean))]
      setProgress({ done: 0, total: companies.length })
      setResults(await scanEmails(companies, done => setProgress({ done, total: companies.length })))
    } catch (err) {
      console.error('Scan failed:', err)
      await alert('Scan failed', errorMessage(err))
    } finally {
      setProgress(null)
      setScanning(false)
    }
  }

  return (
    <Screen>
      <Text color={theme.textMuted} fontSize={14} iosRenderer="label">
        Scan your Gmail for replies from companies you applied to.
      </Text>

      <Button title="Scan emails" onPress={handleScan} loading={scanning} />

      {notConnected ? (
        <Card title="Gmail not connected">
          <Text color={theme.textMuted} fontSize={14}>
            Connect your Google account in the web app, then scan again.
          </Text>
        </Card>
      ) : null}

      {progress ? (
        <Text color={theme.textMuted} fontSize={13}>
          {`Scanned ${progress.done} of ${progress.total} companies…`}
        </Text>
      ) : null}

      {results ? (
        <Card title={`Scanned ${results.length} ${results.length === 1 ? 'company' : 'companies'}`}>
          {results
            .filter(result => result.suggestedStatus)
            .map(result => (
              <Text key={result.company} color={theme.textSecondary} fontSize={14}>
                {`${result.company}: ${result.suggestedStatus}`}
              </Text>
            ))}
          {results.every(result => !result.suggestedStatus) ? (
            <Text color={theme.textMuted} fontSize={14}>
              No replies found.
            </Text>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  )
}
