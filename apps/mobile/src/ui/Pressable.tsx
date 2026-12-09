import { useState, type ReactNode } from 'react'
import { View } from 'nitro-ui-renderer'
import type { ComponentProps } from 'react'
import { useTap } from './useTap'

type ViewProps = ComponentProps<typeof View>

interface PressableProps {
  onPress?: () => void
  disabled?: boolean
  layout?: ViewProps['layout']
  style?: ViewProps['style']
  children?: ReactNode
}

/** A view that runs `onPress` on tap and dims briefly as feedback. */
export function Pressable({ onPress, disabled, layout, style, children }: PressableProps) {
  const [flash, setFlash] = useState(false)
  const gestures = useTap(() => {
    if (disabled || !onPress) return
    setFlash(true)
    setTimeout(() => setFlash(false), 120)
    onPress()
  })
  const opacity = disabled ? 0.45 : flash ? 0.6 : 1
  return (
    <View layout={layout} style={{ ...style, opacity }} gestureRecognizers={onPress ? gestures : undefined}>
      {children}
    </View>
  )
}
