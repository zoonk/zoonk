import SwiftUI

extension View {
  /// Main's `StickyStartBar`: a visitor's copy of the page's start in the bottom bar, once the
  /// page's own (`pageStart()`) have scrolled away, so one is always in reach and never two.
  func pinnedStart(@ViewBuilder _ start: () -> some View) -> some View {
    modifier(PinnedStart(start: start()))
  }

  /// One of the page's own starts, which `pinnedStart(_:)` stays away from.
  func pageStart() -> some View {
    modifier(PageStart())
  }
}

private struct PinnedStart<Start: View>: ViewModifier {
  @Environment(SessionStore.self) private var session
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var isAway = false

  let start: Start

  func body(content: Content) -> some View {
    if session.state.isSignedOut {
      content
        .onPreferenceChange(PageStartShownKey.self) { isShown in
          // Until the page's own first shows, there's nothing to stand in for.
          guard let isShown else { return }
          withAnimation(reduceMotion ? nil : .easeOut(duration: 0.15)) { isAway = !isShown }
        }
        .bottomBar {
          if isAway {
            start.buttonStyle(.mainAction)
          }
        }
    } else {
      content
    }
  }
}

private struct PageStart: ViewModifier {
  @State private var isShown: Bool?

  func body(content: Content) -> some View {
    content
      .onScrollVisibilityChange(threshold: 0.01) { isShown = $0 }
      .preference(key: PageStartShownKey.self, value: isShown)
  }
}

private struct PageStartShownKey: PreferenceKey {
  static let defaultValue: Bool? = nil

  static func reduce(value: inout Bool?, nextValue: () -> Bool?) {
    guard let next = nextValue() else { return }
    value = value == true || next
  }
}
