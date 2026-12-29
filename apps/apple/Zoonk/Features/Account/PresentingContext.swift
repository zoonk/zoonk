import SwiftUI
import UIKit

/// Where a screen shows, so a system prompt it asks for opens over its own window: an iPad can have
/// several Zoonk windows.
@MainActor
final class PresentingContext {
  fileprivate(set) weak var viewController: UIViewController?
}

extension View {
  func presents(from context: PresentingContext) -> some View {
    background {
      PresentingReader(context: context)
        .frame(width: 0, height: 0)
        .accessibilityHidden(true)
    }
  }
}

private struct PresentingReader: UIViewControllerRepresentable {
  let context: PresentingContext

  func makeUIViewController(context: Context) -> UIViewController {
    let viewController = UIViewController()
    viewController.view.backgroundColor = .clear
    viewController.view.isUserInteractionEnabled = false
    self.context.viewController = viewController
    return viewController
  }

  func updateUIViewController(_ viewController: UIViewController, context: Context) {
    self.context.viewController = viewController
  }
}
