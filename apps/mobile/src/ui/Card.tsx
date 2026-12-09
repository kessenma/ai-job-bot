import type { ReactNode } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { useTheme } from './theme'

export function Card({ title, children }: { title?: string; children?: ReactNode }) {
  const theme = useTheme()
  return (
    <View layout={{ padding: 16, gap: 10 }} style={{ background: theme.card, cornerRadius: 10 }}>
      {title ? (
        <Text color={theme.text} fontSize={17} fontWeight="semibold">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  )
}
