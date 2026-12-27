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
  func callAsFunction(_ id: some Hashable, reduceMotion: Bool) {
    withAnimation(reduceMotion ? nil : .default) {
      proxy?.scrollTo(id)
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
