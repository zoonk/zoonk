import SwiftUI

extension View {
  func forgetsKeptRows<Row: Identifiable>(_ kept: Binding<KeptRows<Row>>) -> some View {
    onVisitEnd { kept.wrappedValue = KeptRows() }
  }
}
