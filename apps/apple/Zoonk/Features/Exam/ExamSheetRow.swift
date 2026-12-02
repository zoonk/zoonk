import SwiftUI

/// Main's `ExamSheetRow`: one fact as a row; what it holds opens in a sheet under the same title.
/// The exam page and the Focus test's result use it.
struct ExamSheetRow<Content: View>: View {
  let title: Text
  let systemImage: String
  var trailing: Text?
  @Binding var isOpen: Bool
  var onDismiss: (() -> Void)?
  @ViewBuilder let content: Content

  var body: some View {
    Button {
      isOpen = true
    } label: {
      ListRow(title) {
        RowSymbol(systemImage)
      } trailing: {
        if let trailing {
          trailing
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
