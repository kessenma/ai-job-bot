import { Platform } from 'nitro-ui-core'
import { Text } from 'nitro-ui-renderer'
import { Pressable } from './Pressable'
import { useTheme } from './theme'

// One-line text. On Android NitroUI 0.4 measures short labels in wrapping rows too narrow and cuts them
// ("Rea…", "30 resul…"), so the label gets a minimum width from its length there.
const ONE_LINE = Platform.OS === 'ios' ? ({ numberOfLines: 1, iosRenderer: 'core-text' } as const) : {}
const minWidth = (label: string, fontSize: number) =>
  Platform.OS === 'android' ? { minWidth: Math.ceil(label.length * fontSize * 0.6) + 2 } : {}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable
      onPress={onPress}
      layout={{ paddingHorizontal: 12, paddingVertical: 6, flexShrink: 0 }}
      style={{ background: active ? theme.primary : theme.cardPressed, cornerRadius: 16 }}
    >
      <Text color={active ? theme.onPrimary : theme.textMuted} fontSize={13} textAlign="center" layout={minWidth(label, 13)} {...ONE_LINE}>
        {label}
      </Text>
    </Pressable>
  )
}
