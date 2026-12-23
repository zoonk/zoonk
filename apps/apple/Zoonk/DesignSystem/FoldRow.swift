import SwiftUI

/// A row that shows the rows after it: they follow it as rows of their own, on the page's left
/// edge, where a `DisclosureGroup`'s content would sit indented under it.
struct FoldRow<Label: View>: View {
  @Binding var isUnfolded: Bool
  @ViewBuilder let label: Label

  var body: some View {
    DisclosureGroup(isExpanded: $isUnfolded) {
    } label: {
      label.multilineTextAlignment(.leading)
    }
  }
}

/// Main's `FoldRow` for the rows a list leaves out ("12 more units"): the fold chevron in the mark
/// column, as on Today, then quiet words where the rows' titles start.
struct MoreRowsFold: View {
  let words: Text
  var onRail = false
  @Binding var isUnfolded: Bool

  private var chevron: some View {
    Image(systemName: "chevron.down")
      .rotationEffect(.degrees(isUnfolded ? 180 : 0))
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
      .accessibilityHidden(true)
  }

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Button {
      withAnimation(reduceMotion ? nil : .default) {
        isUnfolded.toggle()
      }
    } label: {
      ListRow(words.foregroundStyle(.mutedForeground)) {
        chevron.markColumn().opacity(onRail ? 0 : 1)
      } trailing: {
        if onRail { chevron }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .contentShape(.rect)
      .paddedAsDividedRow()
    }
    .padsItselfAsDividedRow()
    .tint(.primary)
    .accessibilityValue(
      isUnfolded
        ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
        : Text("Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed")
    )
  }
}
