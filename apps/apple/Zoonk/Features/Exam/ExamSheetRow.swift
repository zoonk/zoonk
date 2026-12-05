import SwiftUI

/// Main's `ExamSheetRow`: one fact as a row; what it holds opens in a sheet under the same title.
/// The exam page and the Focus test's result use it.
struct ExamSheetRow<Content: View>: View {
  let title: Text
  let systemImage: String
  var trailing: Text?
  /// A state rather than a figure, as main's outline `Badge` beside the title.
  var tag: Text?
  @Binding var isOpen: Bool
  var onDismiss: (() -> Void)?
  @ViewBuilder let content: Content

  var body: some View {
    Button {
      isOpen = true
    } label: {
      ListRow(title, valuePart: (trailing ?? tag).map(RowValuePart.text) ?? .inferred) {
        RowSymbol(systemImage)
      } trailing: {
        if let trailing {
          trailing
        } else if let tag {
          tag.chip()
        }
      }
      .disclosureChevron()
    }
    .sheet(isPresented: $isOpen, onDismiss: onDismiss) {
      DetailsSheet(title: title) {
        content
      }
    }
  }
}
