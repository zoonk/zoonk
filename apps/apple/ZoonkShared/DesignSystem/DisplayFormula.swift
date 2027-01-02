import SwiftUI

struct DisplayFormula: View {
  let inline: RichInline

  var body: some View {
    HorizontalScroll(alignment: .center) {
      RichInlineText(inline)
        .fixedSize()
        .frame(maxWidth: .infinity)
    }
    .environment(\.layoutDirection, .leftToRight)
  }
}

struct FormulaText: AttributedStringKey, Hashable {
  static let name = "formula-text"
  typealias Value = FormulaText
  let spoken: String
  let display: Bool

  struct Part {
    let inline: RichInline
    let display: Bool
  }

  static func split(_ text: AttributedString) -> [Part]? {
    let runs = text.runs[Self.self]
    guard runs.contains(where: { $0.0?.display == true }) else { return nil }
    var result: [Part] = []
    var line = RichInline(text: AttributedString())

    func flush() {
      while line.text.characters.first?.isWhitespace == true { line.text.characters.removeFirst() }
      while line.text.characters.last?.isWhitespace == true { line.text.characters.removeLast() }
      line.spoken = line.spoken?.trimmingCharacters(in: .whitespacesAndNewlines)
      if !line.text.characters.isEmpty { result.append(Part(inline: line, display: false)) }
      line = RichInline(text: AttributedString())
    }

    var start = text.startIndex
    for (formula, range) in runs {
      let lower = max(start, range.lowerBound)
      guard lower < range.upperBound else { continue }
      if let formula, formula.display {
        flush()
        let punctuation = text.characters[range.upperBound...].prefix { ",.;:!?".contains($0) }
        start = punctuation.endIndex
        var shown = AttributedString(text[lower..<start])
        shown[Self.self] = nil
        result.append(
          Part(
            inline: RichInline(text: shown, spoken: formula.spoken + String(punctuation)),
            display: true))
      } else {
        line += RichInline(
          text: AttributedString(text[lower..<range.upperBound]), spoken: formula?.spoken)
      }
    }
    flush()
    return result
  }
}
