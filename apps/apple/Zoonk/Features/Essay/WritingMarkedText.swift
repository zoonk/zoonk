import SwiftUI

/// The learner's text as sent, with what the result talks about underlined and what graders wouldn't
/// read set apart (main's `WritingMarkedText`).
struct WritingMarkedText: View {
  let grade: WritingResult
  let lines: Int?
  let text: String

  @Environment(\.self) private var environment

  var body: some View {
    Text(
      WritingMarks.attributed(
        grade: grade, lines: lines, text: text, noteFont: TypeStyle.data.font(in: environment))
    )
    .typeStyle(.reading)
    .textSelection(.enabled)
    .accessibilityLabel(
      Text(verbatim: WritingMarks.spoken(grade: grade, lines: lines, text: text)))
  }
}

enum WritingMarks {
  struct Piece: Equatable {
    var start: Int
    var end: Int
    var error: Int?
    var ignored: Bool
    var step: Bool
  }

  /// Offsets are UTF-16 code units into the saved text, as the grade's `start` and `ignoredFrom`.
  /// A mark only begins or ends between characters: one whose edge falls inside a character, such
  /// as between an "e" and its accent, takes in the whole character, and one that doesn't fit in
  /// the text isn't drawn.
  static func pieces(grade: WritingResult, text: String) -> [Piece] {
    let edges = characterEdges(text)
    let length = text.utf16.count
    let stepQuote = WritingNextStep(grade: grade, text: text).quote
    let step = stepQuote.flatMap { quote in
      text.range(of: quote).map {
        (
          start: text.utf16.distance(from: text.startIndex, to: $0.lowerBound),
          end: text.utf16.distance(from: text.startIndex, to: $0.upperBound)
        )
      }
    }
    let ignoredFrom =
      grade.ignoredFrom.map { snap(min(max($0, 0), length), edges, up: false) }
      ?? length
    let errors = grade.errors.flatMap(wrongWords).map { span -> (start: Int, end: Int)? in
      guard span.start >= 0, span.end <= length, span.end > span.start else { return nil }
      return (snap(span.start, edges, up: false), snap(span.end, edges, up: true))
    }
    var cuts: Set<Int> = [0, length, ignoredFrom]

    for error in errors.compactMap(\.self) {
      cuts.insert(error.start)
      cuts.insert(error.end)
    }

    if let step {
      cuts.insert(step.start)
      cuts.insert(step.end)
    }

    let points = cuts.sorted()

    return zip(points, points.dropFirst()).map { start, end in
      Piece(
        start: start, end: end,
        error: errors.firstIndex { $0.map { start >= $0.start && start < $0.end } ?? false },
        ignored: start >= ignoredFrom,
        step: step.map { start >= $0.start && start < $0.end } ?? false)
    }
  }

  /// The words a correction changes, where they are in the text; its whole passage when it only adds
  /// (main's `findWrongWords`).
  private static func wrongWords(_ error: WritingResult.LanguageError) -> [(start: Int, end: Int)] {
    let quote = error.quote
    var spans: [(start: Int, end: Int)] = []
    var from = quote.startIndex

    // Every word of the passage in order, so a short one is never found inside another.
    for part in AnswerDiff.correct(quote, to: error.correction) where part.kind != .right {
      for word in part.text.split(whereSeparator: \.isWhitespace) {
        guard
          let range = quote.range(of: word, options: .literal, range: from..<quote.endIndex)
        else { continue }

        from = range.upperBound

        if part.kind == .wrong {
          spans.append(
            (
              error.start + quote.utf16.distance(from: quote.startIndex, to: range.lowerBound),
              error.start + quote.utf16.distance(from: quote.startIndex, to: range.upperBound)
            ))
        }
      }
    }

    return spans.isEmpty ? [(error.start, error.start + quote.utf16.count)] : spans
  }

  /// Where each character of `text` starts, in UTF-16 code units, and where the text ends.
  private static func characterEdges(_ text: String) -> [Int] {
    var edges = [0]
    edges.reserveCapacity(text.utf16.count + 1)

    for character in text {
      edges.append(edges[edges.count - 1] + character.utf16.count)
    }

    return edges
  }

  /// The nearest edge between characters at or before `offset`, or at or after it when `up`.
  private static func snap(_ offset: Int, _ edges: [Int], up: Bool) -> Int {
    if up {
      return edges.first { $0 >= offset } ?? edges[edges.count - 1]
    }

    return edges.last { $0 <= offset } ?? 0
  }

  static func attributed(
    grade: WritingResult, lines: Int?, text: String, noteFont: Font
  ) -> AttributedString {
    let pieces = pieces(grade: grade, text: text)
    var result = AttributedString()

    for (index, piece) in pieces.enumerated() {
      if startsIgnored(pieces, index) {
        var note = AttributedString("\n\(limitNote(lines))\n")
        note.foregroundColor = .warningText
        note.font = noteFont
        result += note
      }

      var part = AttributedString(slice(text, piece.start, piece.end))

      if piece.error != nil {
        part.underlineStyle = Text.LineStyle(
          pattern: .solid, color: Color(.foreground).opacity(0.6))
      } else if piece.step {
        part.underlineStyle = Text.LineStyle(pattern: .dot, color: .warning)
      }

      if piece.ignored {
        part.foregroundColor = .mutedForeground
        part.strikethroughStyle = .single
      }

      result += part
    }

    return result
  }

  /// The text for VoiceOver, which hears where each language error is.
  static func spoken(grade: WritingResult, lines: Int?, text: String) -> String {
    let pieces = pieces(grade: grade, text: text)

    return pieces.enumerated().reduce(into: "") { spoken, next in
      let (index, piece) = next

      if startsIgnored(pieces, index) { spoken += "\n\(limitNote(lines))\n" }

      spoken += slice(text, piece.start, piece.end)

      if let error = piece.error,
        index == pieces.count - 1 || pieces[index + 1].error != error
      {
        spoken += String(
          localized: ", language error", table: "Essay",
          comment:
            "Read by screen readers right after a word of the learner's own text that has a language error."
        )
      }
    }
  }

  private static func startsIgnored(_ pieces: [Piece], _ index: Int) -> Bool {
    pieces[index].ignored && (index == 0 || !pieces[index - 1].ignored)
  }

  private static func limitNote(_ lines: Int?) -> String {
    lines.map {
      String(localized: "Past line \(String($0)): graders stop reading here", table: "Essay")
    } ?? String(localized: "Past the limit: graders stop reading here", table: "Essay")
  }

  /// `start` and `end` fall between characters, as every piece's do.
  private static func slice(_ text: String, _ start: Int, _ end: Int) -> Substring {
    let utf16 = text.utf16
    guard
      let from = utf16.index(utf16.startIndex, offsetBy: start, limitedBy: utf16.endIndex),
      let to = utf16.index(utf16.startIndex, offsetBy: end, limitedBy: utf16.endIndex),
      let lower = String.Index(from, within: text),
      let upper = String.Index(to, within: text),
      lower <= upper
    else { return "" }

    return text[lower..<upper]
  }
}
