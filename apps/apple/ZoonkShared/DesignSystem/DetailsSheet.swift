import SwiftUI

/// Main's `DetailsDrawer`: what's behind a number or a grade, under its title, in a sheet as tall
/// as what it holds. Taller than the screen, it stops at the top and its list scrolls. A `footer`
/// is its one action, in the sheet's bottom bar.
struct DetailsSheet<Content: View, Footer: View>: View {
  let title: Text
  var note: BarNote?
  @ViewBuilder let content: Content
  @ViewBuilder var footer: Footer

  @Environment(\.dismiss) private var dismiss
  @State private var listHeight: CGFloat?
  @State private var footerRoom: CGFloat = 0
  /// Nil until it's measured. A centered sheet, as on an iPad, has none.
  @State private var homeIndicator: CGFloat?

  var body: some View {
    NavigationStack {
      ZoonkList {
        content
      }
      // The footer's bar is in the list's bottom inset.
      .sheetListHeight($listHeight)
      .onScrollGeometryChange(for: CGFloat.self) {
        $0.contentInsets.bottom
      } action: { _, inset in
        footerRoom = inset
      }
      .contentMargins(
        .bottom, Footer.self == EmptyView.self && homeIndicator == 0 ? 16 : nil,
        for: .scrollContent
      )
      .modifier(DetailsFooter(note: note, footer: footer))
      .navigationTitle(title)
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .onGeometryChange(for: CGFloat.self) {
      $0.safeAreaInsets.bottom
    } action: {
      homeIndicator = $0
    }
    // The home indicator's room the sheet adds itself.
    .presentationDetents([contentHeight.map { .height($0) } ?? .large])
    .presentationSizing(FormFittingContent(height: contentHeight))
    .zoonkSheet()
  }

  private var contentHeight: CGFloat? {
    listHeight.map { $0 + max(0, footerRoom - (homeIndicator ?? 0)) }
  }
}

/// Where a sheet is a centered form (iPad), it grows to show every row, as main's dialog does,
/// where detents only set a phone's sheet's height.
private struct FormFittingContent: PresentationSizing {
  let height: CGFloat?

  func proposedSize(for root: PresentationSizingRoot, context: PresentationSizingContext)
    -> ProposedViewSize
  {
    var size = FormPresentationSizing.form.proposedSize(for: root, context: context)

    if let height, let form = size.height, height > form {
      size.height = height
    }

    return size
  }
}

extension DetailsSheet where Footer == EmptyView {
  init(title: Text, @ViewBuilder content: () -> Content) {
    self.init(title: title, content: content) { EmptyView() }
  }
}

private struct DetailsFooter<Footer: View>: ViewModifier {
  let note: BarNote?
  let footer: Footer

  func body(content: Content) -> some View {
    if Footer.self == EmptyView.self {
      content
    } else {
      content.bottomBar(note: note) { footer }
    }
  }
}

/// Main's `SheetRow`: a row that opens a sheet titled as the row, with how much the sheet holds at
/// the row's end (`trailing`). The screen presents the sheet from above its panes: a resize or a
/// fold draws the rows again, and a sheet one of them presented closes with it.
struct SheetRow<Leading: View, Trailing: View>: View {
  let title: Text
  var valuePart = RowValuePart.inferred
  let open: () -> Void
  @ViewBuilder let leading: Leading
  @ViewBuilder let trailing: Trailing

  var body: some View {
    Button(action: open) {
      ListRow(title, valuePart: valuePart) {
        leading
      } trailing: {
        trailing
      }
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .tint(.primary)
    .padsItselfAsDividedRow()
  }
}

extension View {
  /// On the list a sheet holds under its title bar: how tall the sheet must be to show the bar and
  /// every row, for its `.presentationDetents`. The bar is the list's top inset.
  func sheetListHeight(_ height: Binding<CGFloat?>) -> some View {
    onScrollGeometryChange(for: CGFloat?.self) { geometry in
      // The bar's inset leaves for a moment while the keyboard comes up.
      geometry.contentInsets.top > 0
        ? geometry.contentSize.height + geometry.contentInsets.top : nil
    } action: { _, next in
      if let next { height.wrappedValue = next }
    }
  }
}
