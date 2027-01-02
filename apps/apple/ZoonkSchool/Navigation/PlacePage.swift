import SwiftUI

/// A place's own page: its name as the title, then what's there.
struct PlacePage<Action: View, Lead: View, Content: View>: View {
  @Environment(\.pageGap) private var gap
  @Environment(\.horizontalSizeClass) private var sizeClass

  let place: SchoolPlace
  /// What starts something new there, at the end of its title.
  @ViewBuilder let action: Action
  /// What comes first, in the title's own row, for something that stands over both: a list cuts what
  /// a row draws outside itself.
  @ViewBuilder let lead: Lead
  @ViewBuilder let content: Content

  init(
    _ place: SchoolPlace, @ViewBuilder action: () -> Action, @ViewBuilder lead: () -> Lead,
    @ViewBuilder content: () -> Content
  ) {
    self.place = place
    self.action = action()
    self.lead = lead()
    self.content = content()
  }

  /// On a phone the bar at the bottom says it's Today, and the day starts at the top.
  private var showsTitle: Bool { place != .today || sizeClass == .regular }

  var body: some View {
    ZoonkList {
      if showsTitle || Lead.self != EmptyView.self {
        Section {
          VStack(alignment: .leading, spacing: gap) {
            if showsTitle { PageHeader(place.title) { action.besideTitle() } }
            lead
          }
          .listBlock()
        }
      }

      content
    }
    .barTitleAfterHero(String(localized: place.title))
  }
}

extension PlacePage where Action == EmptyView {
  init(_ place: SchoolPlace, @ViewBuilder lead: () -> Lead, @ViewBuilder content: () -> Content) {
    self.init(place, action: { EmptyView() }, lead: lead, content: content)
  }
}

extension PlacePage where Lead == EmptyView {
  init(
    _ place: SchoolPlace, @ViewBuilder action: () -> Action, @ViewBuilder content: () -> Content
  ) {
    self.init(place, action: action, lead: { EmptyView() }, content: content)
  }
}

extension PlacePage where Action == EmptyView, Lead == EmptyView {
  init(_ place: SchoolPlace, @ViewBuilder content: () -> Content) {
    self.init(place, action: { EmptyView() }, lead: { EmptyView() }, content: content)
  }
}
