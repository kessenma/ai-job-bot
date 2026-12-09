import { Text } from 'nitro-ui-renderer'
import { Button, Card, Screen, alert, useTheme } from '../ui'
import { SecureStore } from 'app-securestore'

const store = new SecureStore()

/** Temporary screen used while the other tabs are ported. */
export function PlaceholderScreen({ name }: { name: string }) {
  const theme = useTheme()
  return (
    <Screen>
      <Card title={name}>
        <Text color={theme.textMuted}>Not ported yet.</Text>
        <Button
          title="Test native alert"
          onPress={async () => {
            store.setItem('probe', 'keychain ok')
            const index = await alert('Native alert', `SecureStore says: ${store.getItem('probe')}`, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Fine', style: 'default' },
            ])
            store.removeItem('probe')
            console.log('alert closed with', index, 'probe after remove:', store.getItem('probe'))
          }}
        />
      </Card>
    </Screen>
  )
}
