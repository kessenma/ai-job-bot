export type DialogKeyboard = 'text' | 'url' | 'email'

export interface DialogPromptOptions {
  title: string
  message: string
  placeholder: string
  defaultValue: string
  /** Hide the characters, for passwords. */
  secure: boolean
  keyboard: DialogKeyboard
  confirmText: string
}
