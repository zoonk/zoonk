/// Main's `getChangedWords`: where two sentences differ, by whole words. The words they share at
/// the start and at the end stay plain, and what's between is the change, as "live" in "I live
/// here" against "I've lived here". Each side comes back with its own changed words.
public struct ChangedWords: Equatable {
  public let before: String
  public let changed: String
  public let after: String

  public static func of(answer: String, correct: String) -> (
    answer: ChangedWords, correct: ChangedWords
  ) {
    let answerWords = words(answer)
    let correctWords = words(correct)
    let head = shared(answerWords, correctWords)
    let tail = shared(
      Array(answerWords.dropFirst(head).reversed()), Array(correctWords.dropFirst(head).reversed()))

    func split(_ words: [String]) -> ChangedWords {
      ChangedWords(
        before: words.prefix(head).joined(),
        changed: words[head..<(words.count - tail)].joined(),
        after: words.suffix(tail).joined())
    }

    return (split(answerWords), split(correctWords))
  }

  /// Each word with the space after it, so joining them gives the sentence back.
  private static func words(_ text: String) -> [String] {
    var words: [String] = []
    var current = ""

    for character in text {
      current.append(character)

      if character.isWhitespace {
        words.append(current)
        current = ""
      }
    }

    if !current.isEmpty {
      words.append(current)
    }

    return words
  }

  private static func shared(_ one: [String], _ other: [String]) -> Int {
    zip(one, other).prefix { $0 == $1 }.count
  }
}
