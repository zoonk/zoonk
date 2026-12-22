import SwiftUI

/// A note's or a chord's name in the type role around it.
struct NoteName: View {
  let name: String

  @Environment(\.typeStyle) private var style
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    Text(
      note: name, points: style.pointSize(dynamicTypeSize), weight: style.weight,
      legibility: legibility)
  }
}

extension Text {
  /// Geist has no sharp or flat, and the font iOS falls back to draws them thin and far apart, so
  /// they come from the system's own at the same size and weight.
  init(note: String, points: Double, weight: Font.Weight, legibility: LegibilityWeight?) {
    let words = TypeStyle.drawn(points, weight, legibility: legibility)
    let signs = Font.system(size: points, weight: weight)

    var pieces = LocalizedStringKey.StringInterpolation(
      literalCapacity: 0, interpolationCount: note.count)

    for letter in note {
      let isSign = letter == "♯" || letter == "♭"
      pieces.appendInterpolation(
        Text(verbatim: String(letter)).font(isSign ? signs : words))
    }

    self.init(LocalizedStringKey(stringInterpolation: pieces))
  }
}
