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
}
