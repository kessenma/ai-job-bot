import { useEffect, useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { disconnectGoogle, getGmailStatus } from '../api/gmail'
import { getSession, signOut } from '../api/rpc'
import { deleteLlmModel, getLlmHealth, getLlmModels, switchLlmModel, type ModelStatusInfo } from '../api/llm'
import { getWatchKeywords, setWatchKeywords } from '../api/companies'
import { loadPrefs, savePrefs } from '../lib/prefs'
import { Button, Card, Chip, Pressable, Screen, alert, confirm, errorMessage, prompt, useTheme, type Theme } from '../ui'

const MODEL_URLS: Record<string, string> = {
  '1b': 'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF',
  '3b': 'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF',
  '7b': 'https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF',
}

function openUrl(url: string) {
  Linking.openURL(url).catch(err => console.error('Failed to open URL:', err))
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  const theme = useTheme()
  return (
    <View layout={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <Text color={theme.textSecondary} fontSize={14} numberOfLines={1} iosRenderer="core-text">
        {label}
      </Text>
      <View layout={{ flexShrink: 1 }}>
        <Text color={color ?? theme.textMuted} fontSize={14} numberOfLines={1} iosRenderer="core-text">
          {value}
        </Text>
      </View>
    </View>
  )
}

function Divider() {
  const theme = useTheme()
  return <View layout={{ height: 1 }} style={{ background: theme.border }} />
}

function Link({ title, url }: { title: string; url: string }) {
  const theme = useTheme()
  return (
    <Pressable onPress={() => openUrl(url)} layout={{ paddingVertical: 4 }}>
      <Text color={theme.primary} fontSize={13} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
        {`${title} ↗`}
      </Text>
    </Pressable>
  )
}

function statusText(model: ModelStatusInfo): string {
  if (model.status === 'ready') return model.active ? 'Active' : 'Downloaded'
  if (model.status === 'downloading') return `Downloading ${Math.round(model.download_progress)}%`
  if (model.status === 'loading') return 'Loading...'
  if (model.status === 'error') return `Error: ${model.error || 'Unknown'}`
  return 'Not downloaded'
}

function statusColor(theme: Theme, model: ModelStatusInfo): string {
  if (model.status === 'ready' && model.active) return theme.success
  if (model.status === 'downloading') return theme.primary
  if (model.status === 'loading') return theme.warning
  if (model.status === 'error') return theme.error
  return theme.textMuted
}

export function SettingsScreen({ onOpenEmailScan, onOpenSheets }: { onOpenEmailScan?: () => void; onOpenSheets?: () => void }) {
  const theme = useTheme()
  const [prefs, setPrefs] = useState(loadPrefs)

  const [keywords, setKeywords] = useState<string[] | null>(null)
  useEffect(() => {
    getWatchKeywords().then(setKeywords).catch(() => setKeywords([]))
  }, [])

  async function editKeywords() {
    const text = await prompt('Keywords', {
      message: 'Openings at watched companies count as new when their title contains one of these. Separate with commas.',
      defaultValue: (keywords ?? []).join(', '),
      confirmText: 'Save',
    })
    if (text === undefined) return
    try {
      setKeywords(await setWatchKeywords(text.split(',')))
    } catch (error) {
      await alert('Could not save', errorMessage(error))
    }
  }

  function toggleBlueCard() {
    const next = { ...prefs, blueCardCheck: !prefs.blueCardCheck }
    savePrefs(next)
    setPrefs(next)
  }
  const [authStatus, setAuthStatus] = useState({ configured: false, authenticated: false })
  const [llmConnected, setLlmConnected] = useState(false)
  const [models, setModels] = useState<ModelStatusInfo[]>([])
  const [switching, setSwitching] = useState<string | null>(null)

  useEffect(() => {
    loadStatuses()
  }, [])

  // Poll while any model is downloading or loading.
  useEffect(() => {
    const hasActive = models.some(model => model.status === 'downloading' || model.status === 'loading')
    if (!hasActive) return
    const interval = setInterval(async () => {
      try {
        const res = await getLlmModels()
        setModels(res.models)
      } catch {}
    }, 5000)
    return () => clearInterval(interval)
  }, [models])

  async function loadStatuses() {
    try {
      const [gmail, health, modelsRes] = await Promise.all([
        getGmailStatus(),
        getLlmHealth().catch(() => ({ connected: false })),
        getLlmModels().catch(() => ({ models: [], current_model: null })),
      ])
      setAuthStatus({ configured: gmail.configured, authenticated: gmail.authenticated })
      setLlmConnected(health.connected)
      setModels(modelsRes.models)
    } catch (err) {
      console.error('Failed to load statuses:', err)
    }
  }

  async function handleSwitchModel(modelId: string) {
    setSwitching(modelId)
    try {
      await switchLlmModel(modelId)
      const res = await getLlmModels()
      setModels(res.models)
    } catch (err) {
      await alert('Error', errorMessage(err))
    } finally {
      setSwitching(null)
    }
  }

  async function handleDeleteModel(modelId: string) {
    const ok = await confirm('Delete model', 'This removes the downloaded model file. You can download it again later.', 'Delete', true)
    if (!ok) return
    try {
      await deleteLlmModel(modelId)
      const res = await getLlmModels()
      setModels(res.models)
    } catch (err) {
      await alert('Error', errorMessage(err))
    }
  }

  async function handleDisconnect() {
    try {
      await disconnectGoogle()
      await loadStatuses()
      await alert('Disconnected', 'Google account disconnected.')
    } catch (err) {
      await alert('Error', errorMessage(err))
    }
  }

  return (
    <Screen>
      <Card title="Job search">
        <Text color={theme.textMuted} fontSize={14}>
          Mark whether an ad's salary meets the EU Blue Card minimum (€45,934 a year for IT jobs in 2026).
        </Text>
        <View layout={{ flexDirection: 'row' }}>
          <Chip label={prefs.blueCardCheck ? 'Blue Card check on' : 'Blue Card check off'} active={prefs.blueCardCheck} onPress={toggleBlueCard} />
        </View>
        <Divider />
        <Text color={theme.textMuted} fontSize={14}>
          {`Keywords for watched companies: ${keywords ? keywords.join(', ') : '…'}`}
        </Text>
        <Button title="Edit keywords" variant="secondary" onPress={editKeywords} />
      </Card>

      <Card title="Google API">
        <View>
          <Row
            label="Credentials"
            value={authStatus.configured ? 'Configured' : 'Not configured'}
            color={authStatus.configured ? theme.success : theme.textMuted}
          />
          <Divider />
          <Row
            label="Account"
            value={authStatus.authenticated ? 'Connected' : 'Not connected'}
            color={authStatus.authenticated ? theme.success : theme.textMuted}
          />
        </View>
        {authStatus.authenticated ? (
          <Button title="Disconnect Google" variant="danger" onPress={handleDisconnect} />
        ) : (
          <Text color={theme.textMuted} fontSize={12} numberOfLines={1} iosRenderer="core-text">
            Set up Google in the web app.
          </Text>
        )}
      </Card>

      <Card title="Sheets and email">
        <Text color={theme.textMuted} fontSize={14}>
          Import jobs from your Google Sheet, and check Gmail for replies from companies you applied to.
        </Text>
        <Button title="Google Sheets" variant="secondary" onPress={() => onOpenSheets?.()} />
        <Button title="Scan email" variant="secondary" onPress={() => onOpenEmailScan?.()} />
      </Card>

      <Card title="Server">
        <Row label="Address" value={getSession()?.serverUrl ?? 'Not signed in'} />
        <Row label="Connection" value={getSession()?.pin ? 'Paired (pinned certificate)' : 'Password sign-in'} />
        <Button
          title="Sign out"
          variant="secondary"
          onPress={async () => {
            const ok = await confirm('Sign out?', 'You will need a new pairing link or the password to sign in again.', 'Sign out', true)
            if (ok) await signOut()
          }}
        />
      </Card>

      <Card>
        <View layout={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text color={theme.text} fontSize={17} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
            Cover letter AI
          </Text>
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text color={theme.textMuted} fontSize={12} numberOfLines={1} iosRenderer="core-text">
              {llmConnected ? 'Connected' : 'Offline'}
            </Text>
            <View
              layout={{ width: 8, height: 8 }}
              style={{ background: llmConnected ? theme.success : theme.error, cornerRadius: 4 }}
            />
          </View>
        </View>

        <Text color={theme.textMuted} fontSize={12} lineHeight={18}>
          Powered by Meta Llama. Models are quantized GGUF files downloaded from HuggingFace. Delete models below to free disk space.
        </Text>
        <View layout={{ flexDirection: 'row', gap: 16 }}>
          <Link title="Meta Llama" url="https://ai.meta.com/llama/" />
          <Link title="HuggingFace" url="https://huggingface.co/bartowski" />
        </View>

        {models.length === 0 ? (
          <Text color={theme.textSecondary} fontSize={14}>
            No models available. Is the LLM service running?
          </Text>
        ) : (
          models.map((model, index) => (
            <View key={model.id} layout={{ gap: 4 }}>
              {index > 0 ? <Divider /> : null}
              <View layout={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: index > 0 ? 8 : 0 }}>
                <Pressable onPress={MODEL_URLS[model.id] ? () => openUrl(MODEL_URLS[model.id]!) : undefined}>
                  <Text color={theme.primary} fontSize={14} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
                    {MODEL_URLS[model.id] ? `${model.name} ↗` : model.name}
                  </Text>
                </Pressable>
                <Text color={theme.textMuted} fontSize={12} numberOfLines={1} iosRenderer="core-text">
                  {`${model.size_gb} GB`}
                </Text>
              </View>

              <Text color={statusColor(theme, model)} fontSize={12} numberOfLines={2}>
                {statusText(model)}
              </Text>

              {model.status === 'downloading' ? (
                <View layout={{ height: 4, marginTop: 4 }} style={{ background: theme.border, cornerRadius: 2 }}>
                  <View
                    layout={{ height: 4, width: `${Math.max(0, Math.min(100, model.download_progress))}%` }}
                    style={{ background: theme.primary, cornerRadius: 2 }}
                  />
                </View>
              ) : null}

              {model.status !== 'downloading' && model.status !== 'loading' ? (
                <View layout={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  {!model.active ? (
                    <Button
                      small
                      title={model.downloaded ? 'Activate' : 'Download & activate'}
                      onPress={() => handleSwitchModel(model.id)}
                      loading={switching === model.id}
                      disabled={switching !== null}
                    />
                  ) : null}
                  {model.downloaded ? <Button small variant="danger" title="Delete" onPress={() => handleDeleteModel(model.id)} /> : null}
                </View>
              ) : null}
            </View>
          ))
        )}
      </Card>
    </Screen>
  )
}
