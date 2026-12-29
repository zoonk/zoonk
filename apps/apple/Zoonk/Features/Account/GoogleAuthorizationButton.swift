import SwiftUI
import UIKit

struct GoogleAuthorizationButton: View {
  @ScaledMetric(relativeTo: .body) private var logoSize: CGFloat = 20
  @State private var presentationContext = PresentingContext()

  let isDisabled: Bool
  let action: (UIViewController) -> Void

  var body: some View {
    Button {
      guard let viewController = presentationContext.viewController else {
        return
      }

      action(viewController)
    } label: {
      HStack(spacing: 12) {
        Image("GoogleSignInLogo")
          .resizable()
          .interpolation(.high)
          .scaledToFit()
          .frame(width: logoSize, height: logoSize)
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
    .presents(from: presentationContext)
  }
}

#Preview("Google sign-in") {
  GoogleAuthorizationButton(isDisabled: false, action: { _ in })
    .padding()
}
