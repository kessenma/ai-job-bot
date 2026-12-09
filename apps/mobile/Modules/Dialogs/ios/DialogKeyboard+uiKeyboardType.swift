internal import UIKit

extension DialogKeyboard {
  var uiKeyboardType: UIKeyboardType {
    switch self {
    case .url: return .URL
    case .email: return .emailAddress
    default: return .default
    }
  }
}
