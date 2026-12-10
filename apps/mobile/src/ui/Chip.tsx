import { Text } from 'nitro-ui-renderer'
import { Pressable } from './Pressable'
import { useTheme } from './theme'
import { ONE_LINE, labelMinWidth as minWidth } from './oneLine'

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
