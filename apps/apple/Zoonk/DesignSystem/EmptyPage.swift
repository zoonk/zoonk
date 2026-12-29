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
      Label {
        title.accessibilityAddTraits(.isHeader)
      } icon: {
        Image(systemName: systemImage)
      }
      .labelStyle(StateLabelStyle())

      line
        .typeStyle(.body)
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
