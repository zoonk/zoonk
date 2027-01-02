import SwiftUI

/// One question that fills the screen, as its title. Its answers are `Doors`, or a field with one button
/// pinned under it with `bottomBar`. Inside a page that has more, a question is a section's title.
struct QuestionPage<Content: View>: View {
  let title: String
  var art: Art?
  /// One more fact, for a question that needs it.
  var line: String?
  @ViewBuilder let content: Content

  init(_ title: String, art: Art? = nil, line: String? = nil, @ViewBuilder content: () -> Content) {
    self.title = title
    self.art = art
    self.line = line
    self.content = content()
  }

  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    ScrollView {
      VStack(spacing: 28) {
        VStack(spacing: 16) {
          if let art {
            ArtView(art: art, side: isStacked ? 64 : sizeClass == .regular ? 144 : 96)
          }
          Text(verbatim: title)
            .typeStyle(.heroTitle)
            .wholeWords(title, in: .heroTitle, alignment: .center, balanced: true)
            .accessibilityAddTraits(.isHeader)
          if let line {
            Text(verbatim: line).typeStyle(.reading).foregroundStyle(.mutedForeground)
          }
        }
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)

        content
      }
      .frame(maxWidth: 640)
      .taskColumn(alignment: .center)
    }
    .scrollBounceBehavior(.basedOnSize)
    .keepsTypingInView()
    .background(Color(.background))
    .toolbarTitleDisplayMode(.inline)
  }
}
