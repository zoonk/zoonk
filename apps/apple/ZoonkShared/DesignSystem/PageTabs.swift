import SwiftUI

/// Main's `PageTabs`: a page's views as one row, which scrolls sideways when its names don't fit (a
/// long language, a large text size), its cut edge faded so the learner sees there's more.
struct PageTabs<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    ViewThatFits(in: .horizontal) {
      content

      HorizontalScroll {
        content
          .fixedSize()
      }
      .scrollIndicators(.hidden)
    }
  }
}
