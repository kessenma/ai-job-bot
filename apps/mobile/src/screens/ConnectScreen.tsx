import { useState } from 'react'
import { Platform } from 'nitro-ui-core'
import { Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { signIn } from '../api/rpc'
import { isInsecureRemote, lastServerUrl, normalizeServerUrl, type Session } from '../lib/session'
import { Button, Card, alert, confirm, errorMessage, prompt, useTheme } from '../ui'

const DEFAULT_URL = __DEV__ ? 'http://localhost:3010' : ''

/** First screen: where the web app runs, and its password. */
export function ConnectScreen({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [serverUrl, setServerUrl] = useState(lastServerUrl() ?? DEFAULT_URL)
  const [busy, setBusy] = useState(false)

  async function editAddress() {
    const value = await prompt('Server address', {
      message: 'The address of your Job Bot web app, like jobs.example.com.',
      placeholder: 'jobs.example.com',
      defaultValue: serverUrl,
      keyboard: 'url',
    })
    if (value !== undefined && value.trim()) setServerUrl(normalizeServerUrl(value))
  }

  async function connect() {
    if (!serverUrl) {
      await editAddress()
      return
    }
    if (isInsecureRemote(serverUrl)) {
      const ok = await confirm(
        'Not encrypted',
        'This address uses http, so your password would be sent in the clear. Use https if you can.',
        'Continue',
        true,
      )
      if (!ok) return
    }
    const password = await prompt('Password', {
      message: 'The password you use to sign in to the web app.',
      secure: true,
      confirmText: 'Sign in',
    })
    if (!password) return
    setBusy(true)
    try {
      const session = await signIn(serverUrl, password, Platform.OS === 'ios' ? 'iPhone' : 'Android phone')
      onSignedIn(session)
    } catch (error) {
      await alert('Could not sign in', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View
      layout={{ flex: 1, padding: 20, paddingTop: insets.top + 48, gap: 20 }}
      style={{ background: theme.background }}
    >
      <View layout={{ gap: 6 }}>
        <Text color={theme.text} fontSize={28} fontWeight="bold">
          Job Bot
        </Text>
        <Text color={theme.textMuted} fontSize={15}>
          Connect to the server that runs your job bot.
        </Text>
      </View>
      <Card title="Server">
        <Text color={serverUrl ? theme.text : theme.textMuted} fontSize={15} numberOfLines={1} iosRenderer="core-text">
          {serverUrl || 'No address yet'}
        </Text>
        <Button title={serverUrl ? 'Change address' : 'Set address'} variant="secondary" small onPress={editAddress} />
      </Card>
      <Button title="Sign in" onPress={connect} loading={busy} disabled={!serverUrl} />
      <Text color={theme.textDim} fontSize={12}>
        Google, Sheets and Gmail setup happens in the web app. This app uses what you set up there.
      </Text>
    </View>
  )
}
