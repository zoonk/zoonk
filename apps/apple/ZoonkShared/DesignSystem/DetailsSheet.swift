import SwiftUI

/// Main's `DetailsDrawer`: what's behind a number or a grade, under its title, in a sheet as tall
/// as what it holds. Taller than the screen, it stops at the top and its list scrolls. A `footer`
/// is its one action, in the sheet's bottom bar.
struct DetailsSheet<Content: View, Footer: View>: View {
  let title: Text
  /// Whose what's on it is, where its title doesn't say.
  var subtitle: Text?
  var note: BarNote?
  /// Beside the close button, for what the sheet's title names.
  var action: SheetAction?
  @ViewBuilder let content: Content
  @ViewBuilder var footer: Footer

  @Environment(\.dismiss) private var dismiss
  @Environment(\.holdsSheetsWhileSending) private var holdsWhileSending
  @State private var isSending = false
  @State private var listHeight: CGFloat?
  @State private var footerHeight: CGFloat = 0
  /// Nil until it's measured. A centered sheet, as on an iPad, has none.
  @State private var homeIndicator: CGFloat?

  /// What's on its way is what was on the sheet: closed or changed, it would be sent a second time.
  private var isHeld: Bool { holdsWhileSending && isSending }

  var body: some View {
    NavigationStack {
      ZoonkList {
        content
      }
      .disabled(isHeld)
      .sheetListHeight($listHeight)
      .contentMargins(
        .bottom, Footer.self == EmptyView.self && homeIndicator == 0 ? 16 : nil,
        for: .scrollContent
      )
      .modifier(DetailsFooter(note: note, footer: footer))
      // The bar's own height, never the list's inset under it: a short sheet squeezes that inset, so
      // a height made from it shrinks the sheet again, without end.
      .onPreferenceChange(BarHeightKey.self) { footerHeight = $0 }
      .navigationTitle(title)
      .modifier(SheetSubtitle(words: subtitle))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose(isDisabled: isHeld) { dismiss() }
      .toolbar {
        if let action {
          ToolbarItem(placement: .topBarTrailing) {
            Button(action: action.perform) {
              Label {
                action.label
              } icon: {
                Image(systemName: action.symbol)
              }
            }
          }
        }
      }
    }
    // The home indicator's room the sheet adds itself.
    .presentationDetents([contentHeight.map { .height($0) } ?? .large])
    .presentationSizing(FormFittingContent(height: contentHeight))
    .onPreferenceChange(IsSendingKey.self) { isSending = $0 }
    .interactiveDismissDisabled(isHeld)
    .zoonkSheet()
  }

  private var contentHeight: CGFloat? {
    listHeight.map { $0 + footerHeight }
  }
}

extension EnvironmentValues {
  /// A sheet stays open and as it is while its button sends, as the schools' web's forms do.
  @Entry var holdsSheetsWhileSending = false
}

struct SheetAction {
  let label: Text
  let symbol: String
  let perform: () -> Void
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
  init(title: Text, subtitle: Text? = nil, @ViewBuilder content: () -> Content) {
    self.init(title: title, subtitle: subtitle, content: content) { EmptyView() }
  }
}

/// An empty one would still take its line.
private struct SheetSubtitle: ViewModifier {
  let words: Text?

  func body(content: Content) -> some View {
    if let words { content.navigationSubtitle(words) } else { content }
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
