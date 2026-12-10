import { Platform } from 'nitro-ui-core'

// One-line labels. On Android, NitroUI 0.4 lays out a one-line label before its font is applied and
// the label ends up too narrow ("Rea…", "A recruiter reached o…"). Until that is fixed, Android labels
// get a minimum width estimated from their length, and no line limit.
export const ONE_LINE = Platform.OS === 'ios' ? ({ numberOfLines: 1, iosRenderer: 'core-text' } as const) : {}

export function labelMinWidth(label: string, fontSize: number, bold = false): { minWidth?: number } {
  if (Platform.OS !== 'android') return {}
  return { minWidth: Math.ceil(label.length * fontSize * (bold ? 0.64 : 0.6)) + 2 }
}
