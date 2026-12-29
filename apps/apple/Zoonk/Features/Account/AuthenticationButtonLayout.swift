import SwiftUI

let authenticationButtonMaximumWidth: CGFloat = 360

private struct AuthenticationButtonFrame: ViewModifier {
  @ScaledMetric(relativeTo: .body) private var height = ZoonkButtonStyle.height(.large)
  @Environment(\.colorScheme) private var colorScheme

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
    content
      .frame(maxWidth: .infinity, minHeight: height)
      .background(colorScheme == .dark ? Color.black : .white)
      .clipShape(shape)
      .contentShape(shape)
      .overlay {
        shape.strokeBorder(Color(.input)).allowsHitTesting(false)
      }
  }
}

extension View {
  func authenticationButtonFrame() -> some View {
    modifier(AuthenticationButtonFrame())
  }
}

struct AuthenticationButtonStyle: ButtonStyle {
  /// Keeps the "Last used" mark on the outline off words that wrap.
  @ScaledMetric(relativeTo: .body) private var verticalPadding = 8.0
  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.colorScheme) private var colorScheme

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.system(.body, weight: .medium))
      .foregroundStyle(colorScheme == .dark ? Color.white : .black)
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, ZoonkButtonStyle.horizontalPadding(.large))
      .padding(.vertical, verticalPadding)
      .wholeButtonLabel()
      .authenticationButtonFrame()
      .opacity(isEnabled ? (configuration.isPressed ? 0.72 : 1) : 0.45)
  }
}
