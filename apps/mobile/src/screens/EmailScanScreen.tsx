import { useState } from 'react'
import { Text } from 'nitro-ui-renderer'
import { getGmailStatus, scanEmails } from '../api/gmail'
import { getJobs } from '../api/jobs'
import { Button, Card, Screen, alert, errorMessage, useTheme } from '../ui'

export function EmailScanScreen() {
  const theme = useTheme()
  const [scanning, setScanning] = useState(false)
  const [results, setResults] = useState<unknown[] | null>(null)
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
      setResults(await scanEmails(companies))
    } catch (err) {
      console.error('Scan failed:', err)
      await alert('Scan failed', errorMessage(err))
    } finally {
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

      {results ? <Card title={`Scanned ${results.length} ${results.length === 1 ? 'company' : 'companies'}`} /> : null}
    </Screen>
  )
}
