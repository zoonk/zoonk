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
    let text = verified ? titleWithCheck : Text(withSigns: title)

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
