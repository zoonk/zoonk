import SwiftUI

/// Main's `ExamSheetRow`: one fact as a row; what it holds opens in a sheet under the same title,
/// which the screen presents from above its panes, as `SheetRow`'s.
/// The exam page and the Focus test's result use it.
struct ExamSheetRow<Title: PageTitleSource>: View {
  let title: Title
  let systemImage: String
  var trailing: Text?
  /// A state rather than a figure, as main's outline `Badge` beside the title.
  var tag: Text?
  let open: () -> Void

  var body: some View {
    Button(action: open) {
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
  }
}
