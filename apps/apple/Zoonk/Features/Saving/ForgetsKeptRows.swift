import SwiftUI

extension View {
  /// Forgets the kept rows as the learner leaves the page, including for a task that covers it, such
  /// as a lesson opened from it: the page under a task never disappears.
  func forgetsKeptRows<Row: Identifiable>(_ kept: Binding<KeptRows<Row>>) -> some View {
    modifier(ForgetsKeptRows(kept: kept))
  }
}

private struct ForgetsKeptRows<Row: Identifiable>: ViewModifier {
  @Environment(\.isCoveredByTask) private var isCovered
  @Binding var kept: KeptRows<Row>

  func body(content: Content) -> some View {
    content
      .onChange(of: isCovered) {
        if isCovered {
          kept = KeptRows()
        }
      }
      .onDisappear {
        kept = KeptRows()
      }
  }
}
