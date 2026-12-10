import { Text, View } from 'nitro-ui-renderer'
import { useTheme } from './theme'
import { ONE_LINE, labelMinWidth as minWidth } from './oneLine'

export type BadgeTone = 'neutral' | 'good' | 'warn' | 'info'

/** A small label on a job: salary, contract, agency, language. */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const theme = useTheme()
  const color = tone === 'good' ? theme.success : tone === 'warn' ? theme.warning : tone === 'info' ? theme.primaryLight : theme.textMuted
  return (
    <View layout={{ paddingHorizontal: 8, paddingVertical: 3, flexShrink: 0 }} style={{ background: theme.background, cornerRadius: 10 }}>
      <Text color={color} fontSize={12} textAlign="center" layout={minWidth(label, 12)} {...ONE_LINE}>
        {label}
      </Text>
    </View>
  )
}
