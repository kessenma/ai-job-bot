import type { ReactNode } from 'react'
import { ScrollView, ScrollViewContent, View } from 'nitro-ui-renderer'
import { Spinner } from './Spinner'
import { useTheme } from './theme'

/**
 * A scrolling page with the app background. The native navigation bar handles the top inset.
 * Pass `loading` instead of returning a spinner first: a ScrollView that mounts after the screen
 * appears misses the navigation bar inset and its content slides under the bar.
 */
export function Screen({ children, loading }: { children?: ReactNode; loading?: boolean }) {
  const theme = useTheme()
  return (
    <View layout={{ flex: 1 }} style={{ background: theme.background }}>
      <ScrollView layout={{ flex: 1 }}>
        <ScrollViewContent layout={{ padding: 16, gap: 16, paddingBottom: 32 }}>
          {loading ? (
            <View layout={{ paddingVertical: 48, alignItems: 'center' }}>
              <Spinner size={10} />
            </View>
          ) : (
            children
          )}
        </ScrollViewContent>
      </ScrollView>
    </View>
  )
}
