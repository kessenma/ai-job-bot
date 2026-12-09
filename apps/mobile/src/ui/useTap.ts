import { useMemo, useRef } from 'react'
import { TapGestureRecognizer } from 'nitro-ui-renderer'

/**
 * A tap recognizer that always calls the latest `onTap`, so callers can pass inline closures
 * without re-creating the native recognizer on every render.
 */
export function useTap(onTap: (() => void) | undefined) {
  const latest = useRef(onTap)
  latest.current = onTap
  return useMemo(() => {
    const recognizer = new TapGestureRecognizer()
    recognizer.onTap = () => latest.current?.()
    return [recognizer]
  }, [])
}
