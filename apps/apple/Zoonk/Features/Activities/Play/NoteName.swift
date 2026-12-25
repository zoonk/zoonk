import SwiftUI

/// A note's or a chord's name in the type role around it.
struct NoteName: View {
  let name: AttributedString

  init(name: String) {
    self.name = AttributedString(name)
  }

  init(_ name: AttributedString) {
    self.name = name
  }

  @Environment(\.typeStyle) private var style
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    Text(
      name.drawingNoteSigns(
        points: style.pointSize(dynamicTypeSize),
        weight: legibility == .bold ? style.weight.withBoldText : style.weight))
  }
}

extension AttributedString {
  /// Its sharps and flats in the system font, as `Text(note:)` draws them, for words that name a
  /// note.
  func drawingNoteSigns(points: Double, weight: Font.Weight) -> AttributedString {
    var text = self
    for index in characters.indices where Text.isNoteSign(characters[index]) {
      text[index..<characters.index(after: index)].font = .system(size: points, weight: weight)
    }
    return text
  }
}

extension Text {
  fileprivate static func isNoteSign(_ letter: Character) -> Bool {
    letter == "♯" || letter == "♭"
  }

  /// Geist has no sharp or flat, and the font iOS falls back to draws them thin and far apart, so
  /// they come from the system's own at the same size and weight.
  init(note: String, points: Double, weight: Font.Weight, legibility: LegibilityWeight?) {
    let words = TypeStyle.drawn(points, weight, legibility: legibility)
    let signs = Font.system(size: points, weight: weight)

    var pieces = LocalizedStringKey.StringInterpolation(
      literalCapacity: 0, interpolationCount: note.count)

    for letter in note {
      pieces.appendInterpolation(
        Text(verbatim: String(letter)).font(Self.isNoteSign(letter) ? signs : words))
    }

    self.init(LocalizedStringKey(stringInterpolation: pieces))
  }
}
