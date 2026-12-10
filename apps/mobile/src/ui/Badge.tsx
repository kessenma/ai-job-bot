import { Platform } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { useTheme } from './theme'

// One-line text. On Android NitroUI 0.4 measures short labels in wrapping rows too narrow and cuts them
// ("Rea…", "30 resul…"), so the label gets a minimum width from its length there.
const ONE_LINE = Platform.OS === 'ios' ? ({ numberOfLines: 1, iosRenderer: 'core-text' } as const) : {}
const minWidth = (label: string, fontSize: number) =>
  Platform.OS === 'android' ? { minWidth: Math.ceil(label.length * fontSize * 0.6) + 2 } : {}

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
