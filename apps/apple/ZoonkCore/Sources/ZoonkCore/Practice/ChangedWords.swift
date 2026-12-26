/// Main's `getChangedWords`.
public struct ChangedWords: Equatable, Sendable {
  public struct Segment: Equatable, Sendable {
    public let text: String
    public let changed: Bool
  }

  public let segments: [Segment]

  public var sentence: String { segments.map(\.text).joined() }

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
      ChangedWords(segments: segments(answerUnits, kept: answerKept)),
      ChangedWords(segments: segments(correctUnits, kept: correctKept))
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
  private static func common(_ answer: [String], _ correct: [String]) -> ([Bool], [Bool]) {
    let tokens = { (words: [String]) in words.map { AnswerDiff.Token(key: $0, text: $0) } }
    let kinds = AnswerDiff.walk(tokens(correct), tokens(answer)).map(\.kind)

    return (
      kinds.filter { $0 != .wrong }.map { $0 == .same },
      kinds.filter { $0 != .right }.map { $0 == .same }
    )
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
