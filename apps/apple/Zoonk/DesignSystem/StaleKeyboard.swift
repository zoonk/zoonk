import SwiftUI

extension EnvironmentValues {
  /// The window turned or folded while the keyboard was away, so the safe area a new page opens
  /// with may still hold the keyboard the window had before.
  @Entry fileprivate var isKeyboardStale = false
  /// The keyboard is up, or rising, over the window.
  @Entry var isKeyboardShown = false
}

extension View {
  /// Watches the keyboard for `ignoresStaleKeyboard()`, from the window's root so every screen over
  /// it knows.
  func followsKeyboard() -> some View {
    modifier(KeyboardFollower())
  }

  /// Once a keyboard has shown and the window turns, iOS opens every new page, sheet and cover with
  /// the old orientation's keyboard still in its safe area, though it's away (iOS 27.2): the bottom
  /// bar floats a third of the way up until the window turns back. Each page of a navigation stack
  /// reads the keyboard on its own, so this goes on the page, not on the stack.
  func ignoresStaleKeyboard() -> some View {
    modifier(IgnoresStaleKeyboard())
  }

  /// A page's bar at its bottom edge, over the keyboard while one shows. iOS 26 fades the page out
  /// under a bar, where its words still show around the buttons; the hard edge ends it at a line, as
  /// iOS 27 does on its own.
  func bottomSafeAreaBar<Bar: View>(@ViewBuilder _ bar: () -> Bar) -> some View {
    safeAreaBar(edge: .bottom, content: bar)
      .scrollEdgeEffectStyle(.hard, for: .bottom)
      .ignoresStaleKeyboard()
  }
}

private struct KeyboardFollower: ViewModifier {
  @State private var isAway = false
  @State private var isStale = false
  @State private var isShown = false

  func body(content: Content) -> some View {
    content
      .environment(\.isKeyboardStale, isStale)
      .environment(\.isKeyboardShown, isShown)
      // With its insets, the window's size, which a keyboard doesn't change.
      .onGeometryChange(for: CGSize.self) { proxy in
        let insets = proxy.safeAreaInsets
        return CGSize(
          width: proxy.size.width + insets.leading + insets.trailing,
          height: proxy.size.height + insets.top + insets.bottom)
      } action: { _ in
        if isAway { isStale = true }
      }
      .onReceive(
        NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)
      ) { _ in
        isAway = true
        isShown = false
      }
      .onReceive(
        NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)
      ) { _ in
        isAway = false
        isShown = true

        if isStale {
          // The keyboard's own rise: the bar leaves the bottom edge here, not as the safe area
          // changes, which it ignored until now.
          withAnimation(.spring(response: 0.28, dampingFraction: 1)) { isStale = false }
        }
      }
  }
}

private struct IgnoresStaleKeyboard: ViewModifier {
  @Environment(\.isKeyboardStale) private var isStale

  func body(content: Content) -> some View {
    content.ignoresSafeArea(isStale ? .keyboard : [], edges: .bottom)
  }
}
