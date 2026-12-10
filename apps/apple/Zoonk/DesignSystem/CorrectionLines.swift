import SwiftUI

/// Main's `getChangedWords`: where two sentences differ, by whole words. The words they share at
/// the start and at the end stay plain, and what's between is the change, as "live" in "I live
/// here" against "I've lived here". Each side comes back with its own changed words. Sentences
/// written without spaces, such as Chinese or Japanese, compare by character.
struct ChangedWords: Equatable {
  let before: String
  let changed: String
  let after: String

  static func of(answer: String, correct: String) -> (answer: ChangedWords, correct: ChangedWords) {
    let byCharacter =
      !answer.contains(where: \.isWhitespace)
      && !correct.contains(where: \.isWhitespace)
    let answerWords = byCharacter ? answer.map(String.init) : words(answer)
    let correctWords = byCharacter ? correct.map(String.init) : words(correct)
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

/// Main's `CaseLine`: a sentence behind a ✕ or a ✓, its changed words struck and tinted where it's
/// wrong and tinted where it's right. `label` is what VoiceOver says before the sentence, and
/// `language` the one it's written in.
struct CorrectionLine: View {
  let parts: ChangedWords
  let isRight: Bool
  let label: Text
  var language: String?

  /// One slot for either mark, so the sentence after a ✕ starts where the one after a ✓ does.
  @ScaledMetric(relativeTo: .footnote) private var markWidth: CGFloat = 16

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: isRight ? "checkmark" : "xmark")
        .typeStyle(.note.weight(.semibold))
        .foregroundStyle(isRight ? Color.success : .destructive)
        .frame(width: markWidth)
        .accessibilityHidden(true)

      Text(sentence)
        .foregroundStyle(Color(.foreground))
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityValue(Text(inLanguage(parts.before + parts.changed + parts.after)))
  }

  /// The changed run keeps its spacing outside the mark, so the mark hugs the words.
  private var sentence: AttributedString {
    let words = String(parts.changed.reversed().drop { $0.isWhitespace }.reversed())
    var marked = AttributedString(words)
    marked.backgroundColor = (isRight ? Color.success : .destructive).opacity(0.12)
    marked.foregroundColor = isRight ? .successText : .destructiveText

    if !isRight {
      marked.strikethroughStyle = Text.LineStyle(
        pattern: .solid, color: Color.destructive.opacity(0.7))
    }

    var sentence =
      AttributedString(parts.before) + marked
      + AttributedString(String(parts.changed.dropFirst(words.count)))
      + AttributedString(parts.after)
    sentence.languageIdentifier = language
    return sentence
  }

  private func inLanguage(_ text: String) -> AttributedString {
    var spoken = AttributedString(text)
    spoken.languageIdentifier = language
    return spoken
  }
}
