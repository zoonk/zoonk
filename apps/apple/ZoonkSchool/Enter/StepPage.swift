import SwiftUI

/// One question of the way in: its words as the title, what answers it, and the other ways under it.
struct StepPage<Content: View>: View {
  var school: ClassNumbers.School?
  let title: LocalizedStringResource?
  var isCentered = false
  /// Whose app this is, where no school's name says it.
  var showsMark = false
  @ViewBuilder let content: Content

  init(
    _ title: LocalizedStringResource?, school: ClassNumbers.School? = nil, isCentered: Bool = false,
    showsMark: Bool = false,
    @ViewBuilder content: () -> Content
  ) {
    self.title = title
    self.school = school
    self.isCentered = isCentered
    self.showsMark = showsMark
    self.content = content()
  }

  var body: some View {
    ScrollView {
      VStack(alignment: isCentered ? .center : .leading, spacing: 24) {
        if showsMark {
          Image(.zoonkMark)
            .resizable()
            .renderingMode(.template)
            .scaledToFit()
            .frame(width: 48, height: 48)
            .foregroundStyle(Color(.foreground))
            .padding(.top, 24)
            .accessibilityHidden(true)
        }

        if let school {
          HStack(spacing: 10) {
            SchoolCrest(school)
            Text(verbatim: school.name)
              .typeStyle(.rowTitle)
          }
          .accessibilityElement(children: .combine)
        }

        if let title {
          Text(title)
            .typeStyle(.pageTitle)
            .multilineTextAlignment(isCentered ? .center : .leading)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
        }

        content
      }
      .frame(maxWidth: isCentered ? 400 : nil)
      .taskColumn(alignment: isCentered ? .center : .leading)
    }
    .scrollBounceBehavior(.basedOnSize)
    .keepsTypingInView()
    .background(Color(.background))
    .toolbarTitleDisplayMode(.inline)
  }
}

/// The other ways in, each a row.
struct WayRow: View {
  let symbol: String
  let title: LocalizedStringResource
  var detail: LocalizedStringResource?
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      ListRow(title, description: detail.map { Text($0) }) {
        RowSymbol(symbol)
      }
      .disclosureChevron()
      .frame(maxWidth: .infinity, minHeight: minimumRowHeight, alignment: .leading)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

struct WayRows<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    VStack(spacing: 0) {
      Group(subviews: content) { rows in
        ForEach(rows) { row in
          if row.id != rows.first?.id { Divider() }
          row.padding(.vertical, 4)
        }
      }
    }
  }
}
