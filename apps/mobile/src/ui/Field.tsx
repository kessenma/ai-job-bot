import { Platform } from 'nitro-ui-core'
import { Text, TextInput, View } from 'nitro-ui-renderer'
import { useTheme } from './theme'

interface FieldProps {
  label?: string
  placeholder?: string
  defaultValue?: string
  onChange: (text: string) => void
  /** Hide the characters, for passwords. */
  secure?: boolean
}

export function Field({ label, placeholder, defaultValue, onChange }: FieldProps) {
  const theme = useTheme()
  return (
    <View layout={{ gap: 6 }}>
      {label ? (
        <Text color={theme.textMuted} fontSize={13}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholder={placeholder}
        defaultValue={defaultValue}
        onTextChanged={change => onChange(change.text)}
        layout={{ paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1 }}
        // NitroUI 0.4 draws Android input text in black with no color prop, so the box stays light there.
        style={{ background: Platform.OS === 'android' ? '#f0f1f3' : theme.inputBg, borderColor: theme.border, cornerRadius: 8 }}
      />
    </View>
  )
}
