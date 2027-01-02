import SwiftUI

/// A scroll view whose content, when it fills the height, is at least as tall as the scroll view,
/// so a part that waits at its bottom (a word bank) sits there and holds still while what's above it
/// grows. Centered, a short page sits in the middle of the room, as main's stage.
struct FillingScrollView<Content: View>: View {
  var fillsHeight = false
  var centersContent = false
  /// Centered on the whole page, its bar included, level with what faces it on an open book.
  var centersOnPage = false
  @ViewBuilder let content: Content

  @State private var visibleHeight: CGFloat?
  @State private var barRoom: CGFloat = 0

  var body: some View {
    ScrollViewReader { proxy in
      ScrollView {
        content
          .padding(.top, centersOnPage ? barRoom : 0)
          .frame(
            minHeight: fillsHeight || centersContent ? visibleHeight : nil,
            alignment: centersContent ? .center : .top)
      }
      // The scroll view's own geometry can keep the height from before a phone was turned.
      .onGeometryChange(for: CGFloat.self, of: \.size.height) { visibleHeight = $0 }
      .onGeometryChange(for: CGFloat.self) {
        max(0, $0.safeAreaInsets.bottom - $0.safeAreaInsets.top)
      } action: {
        barRoom = $0
      }
      .environment(\.scrollIntoView, ScrollIntoView(proxy: proxy))
    }
  }
}

/// Brings a view of the scroll view around it into sight, as little as it can, gliding unless
/// motion is reduced.
struct ScrollIntoView {
  fileprivate let proxy: ScrollViewProxy?

  @MainActor
  func callAsFunction(_ id: some Hashable, anchor: UnitPoint? = nil, reduceMotion: Bool) {
    withAnimation(reduceMotion ? nil : .default) {
      proxy?.scrollTo(id, anchor: anchor)
    }
  }
}

extension EnvironmentValues {
  @Entry var scrollIntoView = ScrollIntoView(proxy: nil)
}

extension View {
  /// Scrolls into sight as it shows, such as a verdict that arrives below the fold or under the
  /// bottom bar.
  func scrollsIntoSightWhenShown() -> some View {
    modifier(ScrollsIntoSightWhenShown())
  }

  /// Scrolls back into sight each time what it shows changes, such as the next question over answers
  /// a scroll below it.
  func scrollsIntoSight(onChange value: some Equatable) -> some View {
    modifier(ScrollsIntoSightOnChange(value: value))
  }

  /// While it's written in, all of this shows over the keyboard and the bar on top of it.
  func staysOverKeyboard(isFocused: Bool) -> some View {
    modifier(StaysOverKeyboard(isFocused: isFocused))
  }
}

private struct StaysOverKeyboard: ViewModifier {
  private static let keyboardShown = NotificationCenter.default.publisher(
    for: UIResponder.keyboardDidShowNotification)

  @Environment(\.scrollIntoView) private var scrollIntoView
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var id = UUID()

  let isFocused: Bool

  func body(content: Content) -> some View {
    content
      .background {
        Color.clear
          .padding(.vertical, -16)
          .id(id)
      }
      .onReceive(Self.keyboardShown) { _ in
        guard isFocused else { return }
        // iOS brings the caret's own line up as the keyboard arrives, and would undo this before.
        Task { @MainActor in
          try? await Task.sleep(for: .milliseconds(350))
          scrollIntoView(id, anchor: .bottom, reduceMotion: reduceMotion)
        }
      }
  }
}

private struct ScrollsIntoSightOnChange<Value: Equatable>: ViewModifier {
  @Environment(\.scrollIntoView) private var scrollIntoView
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var id = UUID()

  let value: Value

  func body(content: Content) -> some View {
    content
      .id(id)
      .onChange(of: value) { scrollIntoView(id, reduceMotion: reduceMotion) }
  }
}

private struct ScrollsIntoSightWhenShown: ViewModifier {
  @Environment(\.scrollIntoView) private var scrollIntoView
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var id = UUID()

  func body(content: Content) -> some View {
    content
      // What's brought into sight reaches main's 16 past each edge, so it never ends on one.
      .background {
        Color.clear
          .padding(.vertical, -16)
          .id(id)
      }
      // After it's laid out, so the scroll view knows where it is.
      .task { scrollIntoView(id, reduceMotion: reduceMotion) }
  }
}
