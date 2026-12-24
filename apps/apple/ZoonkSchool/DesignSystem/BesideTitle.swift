import SwiftUI

extension View {
  /// Buttons at the end of a page's title. They're taller than its line, so they take a line's room:
  /// a page with them and one without start their title at the same height.
  func besideTitle() -> some View { modifier(BesideTitle()) }
}

private struct BesideTitle: ViewModifier {
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .title) private var line = 28.0

  func body(content: Content) -> some View {
    content.frame(height: isStacked ? nil : line)
  }
}
