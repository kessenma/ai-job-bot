internal import NitroModules
internal import UIKit

final class HybridDialogs: HybridDialogsSpec {
  func alert(title: String, message: String, buttons: [DialogButton]) throws -> any Promise<Double> {
    let promise: any Promise<Double> = .pending()
    DispatchQueue.main.async {
      guard let presenter = UIViewController.topPresented() else {
        promise.reject(error: RuntimeError("No window to show the alert in."))
        return
      }
      let controller = UIAlertController(
        title: title.isEmpty ? nil : title,
        message: message.isEmpty ? nil : message,
        preferredStyle: .alert
      )
      let choices = buttons.isEmpty ? [DialogButton(text: "OK", style: .default)] : buttons
      for (index, button) in choices.enumerated() {
        controller.addAction(UIAlertAction(title: button.text, style: button.style.alertActionStyle) { _ in
          promise.resolve(result: Double(index))
        })
      }
      presenter.present(controller, animated: true)
    }
    return promise
  }

  func prompt(options: DialogPromptOptions) throws -> any Promise<String?> {
    let promise: any Promise<String?> = .pending()
    DispatchQueue.main.async {
      guard let presenter = UIViewController.topPresented() else {
        promise.reject(error: RuntimeError("No window to show the dialog in."))
        return
      }
      let controller = UIAlertController(
        title: options.title.isEmpty ? nil : options.title,
        message: options.message.isEmpty ? nil : options.message,
        preferredStyle: .alert
      )
      controller.addTextField { field in
        field.placeholder = options.placeholder
        field.text = options.defaultValue
        field.isSecureTextEntry = options.secure
        field.autocapitalizationType = .none
        field.autocorrectionType = .no
        field.keyboardType = options.keyboard.uiKeyboardType
        if options.secure { field.textContentType = .password }
      }
      controller.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in
        promise.resolve(result: nil)
      })
      controller.addAction(UIAlertAction(title: options.confirmText.isEmpty ? "OK" : options.confirmText, style: .default) { _ in
        promise.resolve(result: controller.textFields?.first?.text ?? "")
      })
      presenter.present(controller, animated: true)
    }
    return promise
  }
}
