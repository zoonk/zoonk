import SwiftUI

/// Main's `DetailsDrawer`: what's behind a number or a grade, under its title, in a sheet as tall
/// as what it holds. Taller than the screen, it stops at the top and its list scrolls. A `footer`
/// is its one action, in the sheet's bottom bar.
struct DetailsSheet<Content: View, Footer: View>: View {
  let title: Text
  @ViewBuilder let content: Content
  @ViewBuilder var footer: Footer

  @Environment(\.dismiss) private var dismiss
  @State private var height: CGFloat?

  var body: some View {
    NavigationStack {
      ZoonkList {
        content
      }
      // The bar over the list is its top inset; the home indicator's room the sheet adds itself.
      .onScrollGeometryChange(for: CGFloat.self) { geometry in
        geometry.contentSize.height + geometry.contentInsets.top
      } action: { _, height in
        self.height = height
      }
      .modifier(DetailsFooter(footer: footer))
      .navigationTitle(title)
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .presentationDetents([height.map { .height($0) } ?? .large])
    .zoonkSheet()
  }
}

extension DetailsSheet where Footer == EmptyView {
  init(title: Text, @ViewBuilder content: () -> Content) {
    self.init(title: title, content: content) { EmptyView() }
  }
}

private struct DetailsFooter<Footer: View>: ViewModifier {
  let footer: Footer

  func body(content: Content) -> some View {
    if Footer.self == EmptyView.self {
      content
    } else {
      content.bottomBar { footer }
    }
  }
}

/// Main's `SheetRow`: a row that opens a sheet titled as the row, with how much the sheet holds at
/// the row's end (`trailing`) and its one action (`footer`) in the sheet's bar. `isOpen` is kept
/// by the screen, above anything a resize draws again. What the sheet's rows open over the screen
/// waits for `onDismiss`, once the sheet is gone.
struct SheetRow<Leading: View, Trailing: View, Content: View, Footer: View>: View {
  let title: Text
  @Binding var isOpen: Bool
  var onDismiss: (() -> Void)?
  @ViewBuilder let leading: Leading
  @ViewBuilder let trailing: Trailing
  @ViewBuilder let content: Content
  @ViewBuilder var footer: Footer

  var body: some View {
    Button {
      isOpen = true
    } label: {
      ListRow(title) {
        leading
      } trailing: {
        trailing
      }
      .disclosureChevron()
    }
    .tint(.primary)
    .sheet(isPresented: $isOpen, onDismiss: onDismiss) {
      DetailsSheet(title: title) {
        content
      } footer: {
        footer
      }
    }
  }
}

extension SheetRow where Footer == EmptyView {
  init(
    title: Text, isOpen: Binding<Bool>, onDismiss: (() -> Void)? = nil,
    @ViewBuilder leading: () -> Leading, @ViewBuilder trailing: () -> Trailing,
    @ViewBuilder content: () -> Content
  ) {
    self.init(
      title: title, isOpen: isOpen, onDismiss: onDismiss, leading: leading, trailing: trailing,
      content: content
    ) {
      EmptyView()
    }
  }
}
