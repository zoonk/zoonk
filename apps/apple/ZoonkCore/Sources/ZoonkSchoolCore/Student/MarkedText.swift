import Foundation

/// A passage of a student's text that somebody pointed at. Its ends count UTF-16 units, as the
/// school's side counts them.
public struct TextMark: Hashable, Identifiable, Sendable {
  /// From this level a passage does what was asked.
  private static let worksFrom = 3

  public let id: String
  public let level: Int?
  public let span: Range<Int>

  public init(id: String, level: Int?, span: Range<Int>) {
    self.id = id
    self.level = level
    self.span = span
  }

  /// Nil where nobody said.
  public var works: Bool? { level.map { $0 >= Self.worksFrom } }
}

/// A piece of a text, and the mark it's under.
public struct TextPiece: Hashable, Sendable {
  public let text: String
  public let mark: TextMark?

  /// Cuts a text where a passage begins or ends. Where two meet, the open one shows, and one passage
  /// is one piece even where another begins inside it.
  public static func cut(_ text: String, marks: [TextMark], openID: String?) -> [TextPiece] {
    let units = Array(text.utf16)
    let inOrder = marks.filter { $0.id == openID } + marks.filter { $0.id != openID }
    let cuts = Set([0, units.count] + marks.flatMap { [$0.span.lowerBound, $0.span.upperBound] })
      .filter { (0...units.count).contains($0) }
      .sorted()
    var pieces: [(range: Range<Int>, mark: TextMark?)] = []

    for (start, end) in zip(cuts, cuts.dropFirst()) {
      let mark = inOrder.first { $0.span.lowerBound <= start && end <= $0.span.upperBound }

      if let last = pieces.last, let mark, last.mark?.id == mark.id {
        pieces[pieces.count - 1].range = last.range.lowerBound..<end
      } else {
        pieces.append((start..<end, mark))
      }
    }

    return pieces.map {
      TextPiece(text: String(decoding: units[$0.range], as: UTF16.self), mark: $0.mark)
    }
  }
}
