import SwiftUI

extension View {
  /// Runs `end` as the learner leaves the page: for another tab, a page pushed over it, closing it, or
  /// a task opened over it, such as a lesson. A page under a task never disappears, so `onDisappear`
  /// alone would let its late answers close or open things over that task.
  func onVisitEnd(_ end: @escaping () -> Void) -> some View {
    modifier(VisitEnd(end: end))
  }
}

private struct VisitEnd: ViewModifier {
  @Environment(\.isCoveredByTask) private var isCovered
  let end: () -> Void

  func body(content: Content) -> some View {
    content
      .onChange(of: isCovered) {
        if isCovered {
          end()
        }
      }
      .onDisappear(perform: end)
  }
}
