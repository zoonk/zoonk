import SwiftUI
import UIKit

private let googleButtonLogoSize: CGFloat = 20

struct GoogleAuthorizationButton: View {
  @State private var presentationContext = GoogleAuthenticationPresentationContext()

  let isDisabled: Bool
  let action: (GoogleAuthenticationAnchor) -> Void

  var body: some View {
    Button {
      guard let viewController = presentationContext.viewController else {
        return
      }

      action(GoogleAuthenticationAnchor(viewController: viewController))
    } label: {
      HStack(spacing: 12) {
        Image("GoogleSignInLogo")
          .resizable()
          .interpolation(.high)
          .scaledToFit()
          .frame(width: googleButtonLogoSize, height: googleButtonLogoSize)
          .accessibilityHidden(true)

        Text(
          "Continue with Google",
          tableName: "Account",
          comment: "Visible label on the Google sign-in button"
        )
      }
    }
    .buttonStyle(AuthenticationButtonStyle())
    .disabled(isDisabled)
    .background {
      GoogleAuthenticationPresentationReader(presentationContext: presentationContext)
        .frame(width: 0, height: 0)
        .accessibilityHidden(true)
    }
  }

}

@MainActor
private final class GoogleAuthenticationPresentationContext {
  weak var viewController: UIViewController?
}

/// Attached to this button's window, so iPad multiwindow sign-in can't open from another scene.
private struct GoogleAuthenticationPresentationReader: UIViewControllerRepresentable {
  let presentationContext: GoogleAuthenticationPresentationContext

  func makeUIViewController(context: Context) -> UIViewController {
    let viewController = UIViewController()
    viewController.view.backgroundColor = .clear
    viewController.view.isUserInteractionEnabled = false
    presentationContext.viewController = viewController
    return viewController
  }

  func updateUIViewController(_ viewController: UIViewController, context: Context) {
    presentationContext.viewController = viewController
  }
}

#Preview("Google sign-in") {
  GoogleAuthorizationButton(isDisabled: false, action: { _ in })
    .padding()
}
