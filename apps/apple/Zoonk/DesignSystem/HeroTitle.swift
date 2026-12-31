import SwiftUI

/// A catalog page's title, at the top of its hero: the page's heading, which tells the bar when
/// it leaves the screen. `verified` puts the blue check after a name.
struct HeroTitle: View {
  @ScaledMetric(relativeTo: .largeTitle) private var checkSize = 20.0
  let title: String
  let verified: Bool

  init(_ title: String, verified: Bool = false) {
    self.title = title
    self.verified = verified
  }

  var body: some View {
    let text = verified ? titleWithCheck : Text(title)

    text
      .typeStyle(.heroTitle)
      .fixedSize(horizontal: false, vertical: true)
      .layoutBlock(.heading, text: text)
      .accessibilityAddTraits(.isHeader)
      .heroTitle()
  }

  /// Joined to the last word, so the check never starts a line alone.
  private var titleWithCheck: Text {
    var pieces = LocalizedStringKey.StringInterpolation(literalCapacity: 0, interpolationCount: 2)
    pieces.appendInterpolation(Text(verbatim: title + "\u{00A0}"))
    pieces.appendInterpolation(
      Text(VerifiedMark.symbol)
        .font(.system(size: checkSize))
        // Level with the middle of the title's capitals.
        .baselineOffset(checkSize / 4)
        .foregroundStyle(.success)
        .accessibilityLabel(VerifiedMark.label))
    return Text(LocalizedStringKey(stringInterpolation: pieces))
  }
}

extension View {
  /// The screen frame for a page that heads itself with `PageHeader`: it names the page for the next
  /// page's Back, VoiceOver and the iPad and iPhone Duo bars, and the bar shows the name once the
  /// header's title scrolls away. The bar stays inline, since a large title would repeat the
  /// heading; the system draws Back with the previous page's name, and nothing sets room over the
  /// title. While the page has nothing to list (it loads, it's empty, it failed, a gate stands in
  /// its place) the frame draws the header itself, so the title keeps its place in every state.
  func barTitleAfterHero(_ title: String) -> some View {
    modifier(BarTitleAfterHero(title: title))
  }

  /// The hero's title, which tells the bar when it leaves the screen.
  func heroTitle() -> some View {
    modifier(HeroTitleVisibility())
      .headsPage()
  }

  /// What's inside heads the page itself, so `barTitleAfterHero(_:)` adds no header.
  func headsPage() -> some View {
    preference(key: PageHeadKey.self, value: true)
  }

  /// Names the bar of a page its content heads, for VoiceOver and the next page's Back, without
  /// showing the name in it.
  func barName(_ title: Text) -> some View {
    navigationTitle(title)
      .toolbarTitleDisplayMode(.inline)
      .toolbar(removing: .title)
  }
}

extension EnvironmentValues {
  @Entry fileprivate var isHeroTitleShown: Binding<Bool> = .constant(true)
}

private struct BarTitleAfterHero: ViewModifier {
  let title: String

  @State private var isHeroShown = true

  func body(content: Content) -> some View {
    // The system's own title, taken out of the bar while the header shows it. A stand-in item in
    // the title's place, even an invisible one, takes the room the system Back uses for the
    // previous page's name.
    content
      .backgroundPreferenceValue(PageHeadKey.self) { headsItself in
        if !headsItself {
          ZoonkList {
            Section {
              PageHeader(title)
                .environment(\.isHeroTitleShown, .constant(true))
            }
          }
          .scrollDisabled(true)
          .scrollContentBackground(.hidden)
          .lonePage()
        }
      }
      .navigationTitle(title)
      .toolbarTitleDisplayMode(.inline)
      .toolbar(removing: isHeroShown ? .title : nil)
      .environment(\.isHeroTitleShown, $isHeroShown)
  }
}

private struct PageHeadKey: PreferenceKey {
  static let defaultValue = false

  static func reduce(value: inout Bool, nextValue: () -> Bool) {
    value = value || nextValue()
  }
}

private struct HeroTitleVisibility: ViewModifier {
  @Environment(\.isHeroTitleShown) private var isShown

  func body(content: Content) -> some View {
    content.onScrollVisibilityChange { isShown.wrappedValue = $0 }
  }
}
