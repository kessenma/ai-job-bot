import { Android, iOS, type HybridObject } from 'nitro-core'
import type { DialogButton } from './DialogButton'

export * from '#nitro/Dialogs'

/** Native alert dialogs (UIAlertController / AlertDialog). NitroUI has no Alert of its own. */
@iOS({ language: 'swift', implementation: { className: 'HybridDialogs' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridDialogs' } })
export declare class Dialogs extends HybridObject {
  public constructor()
  /** Shows an alert and resolves with the index of the button the user pressed. */
  alert(title: string, message: string, buttons: DialogButton[]): Promise<number>
}
