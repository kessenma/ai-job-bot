import { Text } from 'nitro-ui-renderer'
import { Pressable } from './Pressable'
import { useTheme } from './theme'

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable
      onPress={onPress}
      layout={{ paddingHorizontal: 12, paddingVertical: 6, flexShrink: 0 }}
      style={{ background: active ? theme.primary : theme.card, cornerRadius: 16 }}
    >
      <Text color={active ? theme.onPrimary : theme.textMuted} fontSize={13} numberOfLines={1} iosRenderer="core-text">
        {label}
      </Text>
    </Pressable>
  )
}
