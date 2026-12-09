import { useEffect, useState } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { getSheetsStatus, removeSheetsUrl, setSheetsUrl, syncSheets } from '../api/sheets'
import { Button, Card, Field, Screen, Spinner, alert, errorMessage, useTheme } from '../ui'

export function SheetsScreen() {
  const theme = useTheme()
  const [url, setUrl] = useState('')
  const [configured, setConfigured] = useState(false)
  const [currentUrl, setCurrentUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    loadStatus()
  }, [])

  async function loadStatus() {
    try {
      const status = await getSheetsStatus()
      setConfigured(status.configured)
      setCurrentUrl(status.url)
      if (status.url) setUrl(status.url)
    } catch (err) {
      console.error('Failed to load sheets status:', err)
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    if (!url.trim()) return
    try {
      await setSheetsUrl(url.trim())
      await loadStatus()
      await alert('Saved', 'Sheet URL saved.')
    } catch (err) {
      await alert('Error', errorMessage(err))
    }
  }

  async function handleRemove() {
    try {
      await removeSheetsUrl()
      setUrl('')
      await loadStatus()
    } catch (err) {
      await alert('Error', errorMessage(err))
    }
  }

  async function handleSync() {
    setSyncing(true)
    try {
      const result = await syncSheets()
      alert('Synced', `${result.imported} new, ${result.updated} updated, ${result.skipped} skipped.`)
    } catch (err) {
      alert('Sync failed', errorMessage(err))
    } finally {
      setSyncing(false)
    }
  }

  return (
    <Screen>
      {loading ? (
        <View layout={{ paddingVertical: 32 }}>
          <Spinner size={10} />
        </View>
      ) : configured ? (
        <Card>
          <Text color={theme.success} fontSize={16} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
            Connected
          </Text>
          <Text color={theme.textMuted} fontSize={13} numberOfLines={2}>
            {currentUrl ?? 'Sheet set by the server (GOOGLE_SHEET_ID).'}
          </Text>
          <View layout={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
            <View layout={{ flex: 1 }}>
              <Button title="Sync now" onPress={handleSync} loading={syncing} />
            </View>
            <Button title="Disconnect" variant="danger" onPress={handleRemove} />
          </View>
        </Card>
      ) : (
        <Card>
          <Field
            label="Google Sheets URL"
            placeholder="https://docs.google.com/spreadsheets/d/..."
            defaultValue={url}
            onChange={setUrl}
          />
          <View layout={{ marginTop: 6 }}>
            <Button title="Connect sheet" onPress={handleSave} />
          </View>
        </Card>
      )}
    </Screen>
  )
}
