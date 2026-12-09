internal import UIKit

extension DialogButtonStyle {
  var alertActionStyle: UIAlertAction.Style {
    switch self {
    case .cancel: return .cancel
    case .destructive: return .destructive
    default: return .default
    }
  }
}
