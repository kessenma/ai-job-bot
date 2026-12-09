import { useState } from 'react'
import { Platform } from 'nitro-ui-core'
import { Text, View, useSafeAreaInsets } from 'nitro-ui-renderer'
import { pair, signIn } from '../api/rpc'
import { isInsecureRemote, lastServerUrl, normalizeServerUrl, parsePairingLink, type Session } from '../lib/session'
import { Button, Card, alert, confirm, errorMessage, prompt, useTheme } from '../ui'

const DEFAULT_URL = __DEV__ ? 'http://localhost:3010' : ''

const DEVICE_NAME = Platform.OS === 'ios' ? 'iPhone' : 'Android phone'

/**
 * First screen. Pair with a link from the server (works on a bare IP address, over pinned HTTPS),
 * or sign in with the server's address and password (needs a real certificate).
 */
export function ConnectScreen({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [serverUrl, setServerUrl] = useState(lastServerUrl() ?? DEFAULT_URL)
  const [busy, setBusy] = useState<'pair' | 'password' | null>(null)

  async function pairWithLink() {
    const value = await prompt('Pairing link', {
      message: 'Paste the jobbot://pair link from the web app (Settings → Signed-in phones) or from the server.',
      placeholder: 'jobbot://pair?…',
      keyboard: 'url',
      confirmText: 'Pair',
    })
    if (value === undefined || !value.trim()) return
    await pairWith(value)
  }

  async function pairWith(value: string) {
    const link = parsePairingLink(value)
    if (!link) {
      await alert('Not a pairing link', 'Pairing links start with jobbot://pair. Make a new one and copy all of it.')
      return
    }
    setBusy('pair')
    try {
      onSignedIn(await pair(link, DEVICE_NAME))
    } catch (error) {
      await alert('Could not pair', errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  async function editAddress() {
    const value = await prompt('Server address', {
      message: 'The address of your Job Bot web app, like jobs.example.com.',
      placeholder: 'jobs.example.com',
      defaultValue: serverUrl,
      keyboard: 'url',
    })
    if (value === undefined || !value.trim()) return
    // A pairing link pasted here is what people reach for first; pair with it instead.
    if (/^jobbot:/i.test(value.trim())) {
      await pairWith(value)
      return
    }
    setServerUrl(normalizeServerUrl(value))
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
    setBusy('password')
    try {
      onSignedIn(await signIn(serverUrl, password, DEVICE_NAME))
    } catch (error) {
      await alert('Could not sign in', errorMessage(error))
    } finally {
      setBusy(null)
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
      <Card title="Pair with a link">
        <Text color={theme.textMuted} fontSize={14}>
          Works with a server that only has an IP address. The link carries the server's certificate, so the
          connection is encrypted and checked.
        </Text>
        <Button title="Paste pairing link" onPress={pairWithLink} loading={busy === 'pair'} disabled={busy !== null} />
      </Card>
      <Card title="Or sign in with a password">
        <Text color={serverUrl ? theme.text : theme.textMuted} fontSize={15} numberOfLines={1} iosRenderer="core-text">
          {serverUrl || 'No address yet'}
        </Text>
        <Button title={serverUrl ? 'Change address' : 'Set address'} variant="secondary" small onPress={editAddress} />
        <Button
          title="Sign in"
          variant="secondary"
          onPress={connect}
          loading={busy === 'password'}
          disabled={!serverUrl || busy !== null}
        />
      </Card>
      <Text color={theme.textDim} fontSize={12}>
        Google, Sheets and Gmail setup happens in the web app. This app uses what you set up there.
      </Text>
    </View>
  )
}
