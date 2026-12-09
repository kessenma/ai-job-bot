import { Dialogs, type DialogButton, type DialogKeyboard } from 'app-dialogs'

const dialogs = new Dialogs()

/** Shows a native alert and resolves with the index of the pressed button. */
export function alert(title: string, message = '', buttons: DialogButton[] = []): Promise<number> {
  return dialogs.alert(title, message, buttons)
}

/** OK/Cancel confirmation. Resolves true when the user confirms. */
export async function confirm(
  title: string,
  message: string,
  confirmText = 'OK',
  destructive = false,
): Promise<boolean> {
  const index = await dialogs.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, style: destructive ? 'destructive' : 'default' },
  ])
  return index === 1
}

/**
 * A readable message for an error. Native network errors arrive as the whole NSError description
 * ("Error Domain=NSURLErrorDomain Code=-1003 "A server …" UserInfo={…}"); keep the quoted sentence.
 */
export function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/Error Domain=\S+ Code=-?\d+ "([^"]*)"[\s\S]*$/, '$1').trim()
}

/** Native one-line text prompt. Resolves undefined when cancelled. */
export function prompt(
  title: string,
  options: { message?: string; placeholder?: string; defaultValue?: string; secure?: boolean; keyboard?: DialogKeyboard; confirmText?: string } = {},
): Promise<string | undefined> {
  return dialogs.prompt({
    title,
    message: options.message ?? '',
    placeholder: options.placeholder ?? '',
    defaultValue: options.defaultValue ?? '',
    secure: options.secure ?? false,
    keyboard: options.keyboard ?? 'text',
    confirmText: options.confirmText ?? 'OK',
  })
}
