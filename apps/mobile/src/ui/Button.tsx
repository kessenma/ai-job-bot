import { Text, View } from 'nitro-ui-renderer'
import { Pressable } from './Pressable'
import { Spinner } from './Spinner'
import { useTheme } from './theme'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

interface ButtonProps {
  title: string
  onPress: () => void
  variant?: Variant
  disabled?: boolean
  loading?: boolean
  small?: boolean
}

export function Button({ title, onPress, variant = 'primary', disabled, loading, small }: ButtonProps) {
  const theme = useTheme()
  const background = {
    primary: theme.primary,
    secondary: theme.card,
    danger: theme.error,
    ghost: 'transparent',
  }[variant]
  const color = variant === 'secondary' || variant === 'ghost' ? theme.text : theme.onPrimary
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      layout={{
        paddingVertical: small ? 8 : 12,
        paddingHorizontal: small ? 12 : 16,
        borderWidth: variant === 'secondary' ? 1 : 0,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: small ? 34 : 44,
      }}
      style={{ background, cornerRadius: 8, borderColor: theme.border }}
    >
      {loading ? (
        <Spinner size={6} color={color} />
      ) : (
        <View>
          <Text color={color} fontSize={small ? 13 : 15} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  )
}
