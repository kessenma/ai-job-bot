import { useEffect, useState } from 'react'
import { View } from 'nitro-ui-renderer'
import { useTheme } from './theme'

/**
 * Three pulsing dots. NitroUI has no ActivityIndicator; a timer that changes three opacities is
 * cheap and needs no native code.
 */
export function Spinner({ size = 8, color }: { size?: number; color?: string }) {
  const theme = useTheme()
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setStep(previous => (previous + 1) % 3), 300)
    return () => clearInterval(timer)
  }, [])
  return (
    <View layout={{ flexDirection: 'row', gap: size * 0.75, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 1, 2].map(index => (
        <View
          key={index}
          layout={{ width: size, height: size }}
          style={{ background: color ?? theme.primary, cornerRadius: size / 2, opacity: index === step ? 1 : 0.3 }}
        />
      ))}
    </View>
  )
}

export function CenteredSpinner() {
  const theme = useTheme()
  return (
    <View layout={{ flex: 1, justifyContent: 'center', alignItems: 'center' }} style={{ background: theme.background }}>
      <Spinner size={10} />
    </View>
  )
}
