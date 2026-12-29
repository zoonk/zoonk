import SwiftUI

/// A page with nothing of its own to list yet (a gate, an empty state): its title and line where the
/// page always has them, then `content` right under, all on the page's edge (main's `GatedPage`).
/// The way on is the page's main action, in the page's `bottomBar`.
struct EmptyPage<Content: View>: View {
  let title: LocalizedStringResource
  var description: Text?
  @ViewBuilder let content: Content

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(title, supporting: description)
      }

      Section {
        content
          .listRowSeparator(.hidden)
          .listBlock()
      }
    }
    .lonePage()
  }
}

/// Main's `Empty`: the state's one mark over its title and at most one line, no longer than a
/// readable measure.
struct EmptyMessage<Line: View>: View {
  let title: Text
  let systemImage: String
  @ViewBuilder let line: Line

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Image(systemName: systemImage)
        .typeStyle(.section)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
        .padding(.bottom, 8)

      title
        .typeStyle(.sectionTitle)
        .foregroundStyle(Color(.foreground))
        .accessibilityAddTraits(.isHeader)

      line
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
    .frame(maxWidth: 384, alignment: .leading)
  }
}

extension EmptyMessage where Line == EmptyView {
  init(title: Text, systemImage: String) {
    self.init(title: title, systemImage: systemImage) { EmptyView() }
  }
}
