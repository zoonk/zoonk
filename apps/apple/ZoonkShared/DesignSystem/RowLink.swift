import SwiftUI

/// A list row that pushes a page, ending in main's `RowChevron` as a button row that opens
/// somewhere does (`disclosureChevron()`). The system's own chevron has another size, color and
/// place, so the two kinds of row would read as two kinds of control.
struct RowLink<Value: Hashable, Label: View>: View {
  let value: Value?
  @ViewBuilder let label: Label

  var body: some View {
    NavigationLink(value: value) {
      label
        .frame(maxWidth: .infinity, alignment: .leading)
        .disclosureChevron()
    }
    .navigationLinkIndicatorVisibility(.hidden)
  }
}
