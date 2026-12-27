import SwiftUI

/// A row that shows more of itself under it, with the arrow that says so.
struct FoldButton<Row: View>: View {
  @Binding var isOpen: Bool
  @ViewBuilder let row: Row

  var body: some View {
    Button {
      isOpen.toggle()
    } label: {
      HStack(spacing: MarkColumnMetrics.gap) {
        row
        DisclosureChevron(foldIsOpen: isOpen)
      }
      .contentShape(.rect)
    }
    .tint(.primary)
    .accessibilityValue(
      isOpen
        ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
        : Text("Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed")
    )
  }
}
