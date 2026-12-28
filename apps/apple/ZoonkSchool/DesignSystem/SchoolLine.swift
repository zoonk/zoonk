import SwiftUI

/// Whose school a page or a row is about, for a family with children in several and whoever also
/// works at one.
struct SchoolLine: View {
  let school: SchoolHere?
  /// The child's class there.
  var className: String?
  /// Under a row's title, as small as its other lines.
  var isInRow = false

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      if let school {
        SchoolCrest(school, size: isInRow ? 16 : 18)
          .alignmentGuide(.firstTextBaseline) { $0.height * 0.8 }
      }
      Text(verbatim: [className, school?.name].compactMap(\.self).joinedFacts())
        .typeStyle(isInRow ? .meta : .body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.leading)
    }
  }
}

/// A page's title and what it's about, close under it, as one block.
struct TitleBlock<Title: View, About: View>: View {
  @ViewBuilder let title: Title
  @ViewBuilder let about: About

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      title
      about
    }
    .listBlock()
  }
}
