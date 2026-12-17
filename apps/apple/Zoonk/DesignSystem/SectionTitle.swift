import SwiftUI

/// Main's `PageSectionTitle` as a `Section`'s header: names a block of the page in ink, with a
/// quiet detail or a small action at its end that goes under it when content stacks. A catalog
/// page heads its blocks at main's `text-section`, the `.section` role.
struct SectionTitle<Trailing: View>: View {
  let title: Text
  var alignment: VerticalAlignment = .firstTextBaseline
  var role = TypeStyle.sectionTitle
  @ViewBuilder let trailing: Trailing

  @Environment(\.stacksContent) private var isStacked

  init(
    _ title: Text, alignment: VerticalAlignment = .firstTextBaseline,
    role: TypeStyle = .sectionTitle, @ViewBuilder trailing: () -> Trailing
  ) {
    self.title = title
    self.alignment = alignment
    self.role = role
    self.trailing = trailing()
  }

  var body: some View {
    let heading = title.sectionTitleStyle(role)
    let detail = trailing.typeStyle(.data).foregroundStyle(.mutedForeground)
    let stacked = VStack(alignment: .leading, spacing: 4) {
      heading
      detail
    }
    .frame(maxWidth: .infinity, alignment: .leading)

    Group {
      if isStacked {
        stacked
      } else {
        ViewThatFits(in: .horizontal) {
          HStack(alignment: alignment) {
            heading.fixedSize().frame(maxWidth: .infinity, alignment: .leading)
            // Its capitals on the title's, as main's header centers them (craft E6).
            detail.fixedSize().capitalsLevel(.data, with: role)
          }
          stacked
        }
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .textCase(nil)
  }
}

extension View {
  /// `SectionTitle`'s look for a header that isn't one text, such as a `Label` with its icon. It's
  /// a heading wherever it's drawn, as a `Section`'s header or as a title in a page's block grid.
  func sectionTitleStyle(_ role: TypeStyle = .sectionTitle) -> some View {
    typeStyle(role)
      .foregroundStyle(Color(.foreground))
      .textCase(nil)
      .accessibilityAddTraits(.isHeader)
  }
}

/// Main's `PageSectionLabel`: a quiet label naming a group inside a section, such as what a
/// lesson leads to or a run of topics. It's still a heading for VoiceOver.
struct SectionLabel: View {
  let text: Text

  init(_ text: Text) {
    self.text = text
  }

  var body: some View {
    text
      .typeStyle(.sectionLabel)
      .foregroundStyle(.mutedForeground)
      .textCase(nil)
      .accessibilityAddTraits(.isHeader)
      .layoutSectionText(text)
  }
}

extension SectionTitle where Trailing == EmptyView {
  init(_ title: Text, role: TypeStyle = .sectionTitle) {
    self.init(title, role: role) { EmptyView() }
  }
}

/// Main's `PageSectionFooter` as a `Section`'s footer: the system's would draw it in a gray under
/// AA on white.
struct SectionFooter<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    content
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
      // A plain list draws a footer like a row, between hairlines main doesn't have.
      .listRowSeparator(.hidden)
      .layoutSectionText(content as? Text)
  }
}
