import SwiftUI

/// A place's own page: its name as the title, then what's there.
struct PlacePage<Lead: View, Content: View>: View {
  @Environment(\.pageGap) private var gap

  let place: SchoolPlace
  /// What comes first, in the title's own row, for something that stands over both: a list cuts what
  /// a row draws outside itself.
  @ViewBuilder let lead: Lead
  @ViewBuilder let content: Content

  init(
    _ place: SchoolPlace, @ViewBuilder lead: () -> Lead, @ViewBuilder content: () -> Content
  ) {
    self.place = place
    self.lead = lead()
    self.content = content()
  }

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: gap) {
          PageHeader(place.title)
          lead
        }
        .listBlock()
      }

      content
    }
    .barTitleAfterHero(String(localized: place.title))
  }
}

extension PlacePage where Lead == EmptyView {
  init(_ place: SchoolPlace, @ViewBuilder content: () -> Content) {
    self.init(place, lead: { EmptyView() }, content: content)
  }
}
