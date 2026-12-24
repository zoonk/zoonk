import SwiftUI

/// A place's own page: its name as the title, then what's there.
struct PlacePage<Content: View>: View {
  let place: SchoolPlace
  @ViewBuilder let content: Content

  init(_ place: SchoolPlace, @ViewBuilder content: () -> Content) {
    self.place = place
    self.content = content()
  }

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(place.title)
      }

      content
    }
    .barTitleAfterHero(String(localized: place.title))
  }
}
