import SwiftUI

extension View {
  /// Forgets the kept rows as the learner leaves the page.
  func forgetsKeptRows<Row: Identifiable>(_ kept: Binding<KeptRows<Row>>) -> some View {
    onVisitEnd { kept.wrappedValue = KeptRows() }
  }
}
