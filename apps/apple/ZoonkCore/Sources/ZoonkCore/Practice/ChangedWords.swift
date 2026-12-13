/// Main's `getChangedWords`.
public struct ChangedWords: Equatable, Sendable {
  public struct Segment: Equatable, Sendable {
    public let text: String
    public let changed: Bool

    public init(text: String, changed: Bool) {
      self.text = text
      self.changed = changed
    }
  }

  public let segments: [Segment]

  public var sentence: String { segments.map(\.text).joined() }

  public init(_ segments: [Segment]) {
    self.segments = segments
  }

  public static func of(answer: String, correct: String) -> (
    answer: ChangedWords, correct: ChangedWords
  ) {
    let byCharacter =
      !answer.contains(where: \.isWhitespace)
      && !correct.contains(where: \.isWhitespace)
    let answerUnits = units(answer, byCharacter: byCharacter)
    let correctUnits = units(correct, byCharacter: byCharacter)
    let (answerKept, correctKept) = common(
      answerUnits.filter { !$0.isSpace }.map(\.text),
      correctUnits.filter { !$0.isSpace }.map(\.text))

    return (
      ChangedWords(segments(answerUnits, kept: answerKept)),
      ChangedWords(segments(correctUnits, kept: correctKept))
    )
  }

  private struct Unit {
    let text: String
    let isSpace: Bool
  }

  private static func units(_ text: String, byCharacter: Bool) -> [Unit] {
    var units: [Unit] = []

    for character in text {
      let isSpace = character.isWhitespace

      if !byCharacter, let last = units.last, last.isSpace == isSpace {
        units[units.count - 1] = Unit(text: last.text + String(character), isSpace: isSpace)
      } else {
        units.append(Unit(text: String(character), isSpace: isSpace))
      }
    }

    return units
  }

  /// Of two equally long common runs, it keeps the one that changes the earlier words of `correct`,
  /// so a word that moved is marked on both lines.
  private static func common(_ one: [String], _ other: [String]) -> ([Bool], [Bool]) {
    var lengths = Array(
      repeating: Array(repeating: 0, count: other.count + 1), count: one.count + 1)

    for i in stride(from: one.count - 1, through: 0, by: -1) {
      for j in stride(from: other.count - 1, through: 0, by: -1) {
        lengths[i][j] =
          one[i] == other[j]
          ? lengths[i + 1][j + 1] + 1 : max(lengths[i + 1][j], lengths[i][j + 1])
      }
    }

    var oneKept = Array(repeating: false, count: one.count)
    var otherKept = Array(repeating: false, count: other.count)
    var i = 0
    var j = 0

    while i < one.count, j < other.count {
      if one[i] == other[j] {
        oneKept[i] = true
        otherKept[j] = true
        i += 1
        j += 1
      } else if lengths[i][j + 1] >= lengths[i + 1][j] {
        j += 1
      } else {
        i += 1
      }
    }

    return (oneKept, otherKept)
  }

  /// A space between two changed words joins their mark; any other space stays plain.
  private static func segments(_ units: [Unit], kept: [Bool]) -> [Segment] {
    var words = kept.makeIterator()
    let changed = units.map { $0.isSpace ? nil : !(words.next() ?? true) }
    var segments: [Segment] = []

    for (index, unit) in units.enumerated() {
      let isChanged =
        changed[index]
        ?? (changed[..<index].last { $0 != nil } == true
          && changed[(index + 1)...].first { $0 != nil } == true)

      if let last = segments.last, last.changed == isChanged {
        segments[segments.count - 1] = Segment(text: last.text + unit.text, changed: isChanged)
      } else {
        segments.append(Segment(text: unit.text, changed: isChanged))
      }
    }

    return segments
  }
}
