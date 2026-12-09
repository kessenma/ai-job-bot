import { Android, iOS, type HybridObject } from 'nitro-core'
import type { DialogButton } from './DialogButton'
import type { DialogPromptOptions } from './DialogPromptOptions'

export * from '#nitro/Dialogs'

/** Native alert dialogs (UIAlertController / AlertDialog). NitroUI has no Alert of its own. */
@iOS({ language: 'swift', implementation: { className: 'HybridDialogs' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridDialogs' } })
export declare class Dialogs extends HybridObject {
  public constructor()
  /** Shows an alert and resolves with the index of the button the user pressed. */
  alert(title: string, message: string, buttons: DialogButton[]): Promise<number>
  /**
   * Asks for one line of text in a native dialog. Resolves with the text, or undefined when the
   * user cancels. Used for passwords and URLs, which the renderer's TextInput can't mask or
   * keep from auto-capitalizing.
   */
  prompt(options: DialogPromptOptions): Promise<string | undefined>
}
