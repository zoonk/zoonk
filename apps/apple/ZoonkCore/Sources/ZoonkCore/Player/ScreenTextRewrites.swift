import Foundation
import ZoonkWire

/// The texts a screen reads differently in its fresh copy (the lesson in its other alphabet), to
/// write what the learner picked from it the new way: a tile, a pattern table's ending, a pair.
/// Each word of them is kept too, only for the lesson's own words quoted in feedback: a line in the
/// learner's language keeps "to" or "a" even where Serbian has them.
public struct ScreenTextRewrites: Sendable {
  private var texts: [String: String] = [:]
  private var words: [String: String] = [:]

  public static let none = ScreenTextRewrites()

  /// Each screen's own rewrites, so a word another screen rewrites ("а" for "a") never reaches text
  /// in the learner's language.
  public static func byStep(from shown: [String: LessonStep], to fresh: [LessonStep]) -> [String:
    Self]
  {
    var rewrites: [String: Self] = [:]

    for step in fresh {
      if let before = shown[step.id], before != step {
        var screen = Self()
        screen.collect(before: json(before), after: json(step))
        rewrites[step.id] = screen
      }
    }

    return rewrites
  }

  private init() {}

  /// What the learner typed or said is their own and keeps its letters.
  public func rewrite(_ answer: LessonAnswer) -> LessonAnswer {
    switch answer {
    // A listening answer arranges the translation's tiles, in the learner's language.
    case .typedAnswer, .spokenAnswer, .said, .listening, .unsupported:
      return answer
    default:
      guard let data = try? JSONEncoder().encode(answer),
        let object = try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]),
        let rewritten = try? JSONSerialization.data(
          withJSONObject: rewrite(object), options: [.fragmentsAllowed]),
        let decoded = try? JSONDecoder().decode(LessonAnswer.self, from: rewritten)
      else {
        return answer
      }

      return decoded
    }
  }

  /// The learner's own words in a correction and what was heard keep their letters.
  public func rewrite(_ result: LessonStepResult) -> LessonStepResult {
    var rewritten = result
    rewritten.answerText = result.answerText.map(rewrite)
    rewritten.correctAnswer = result.correctAnswer.map(rewrite)
    rewritten.feedback = result.feedback.map(rewrite)
    rewritten.corrections = result.corrections.map {
      LessonStepResult.Correction(wrong: $0.wrong, right: lessonWords($0.right))
    }
    rewritten.heard = result.heard.map { heard in
      SpokenHeard(
        words: heard.words.map {
          SpokenHeard.Word(text: lessonWords($0.text), status: $0.status, heard: $0.heard)
        },
        wordsToPractice: heard.wordsToPractice.map {
          SpokenHeard.PracticeWord(
            text: lessonWords($0.text), audioUrl: $0.audioUrl, respelling: $0.respelling,
            romanization: $0.romanization, tip: $0.tip, takeClip: $0.takeClip)
        },
        transcriptRomanization: heard.transcriptRomanization)
    }
    return rewritten
  }

  /// The lesson's own words quoted in feedback (a correction's right words, a word to practice).
  private func lessonWords(_ text: String) -> String {
    texts[text]
      ?? text.split(separator: " ", omittingEmptySubsequences: false).map { piece in
        let word = String(piece)
        let bare = Self.bare(word)
        guard !bare.isEmpty, let rewritten = words[bare] else {
          return word
        }

        return word.replacingOccurrences(of: bare, with: rewritten)
      }
      .joined(separator: " ")
  }

  private static func bare(_ word: String) -> String {
    word.trimmingCharacters(in: CharacterSet.letters.union(.decimalDigits).inverted)
  }

  /// A text the screen wrote, whole or word by word (a word bank's answer joins its tiles).
  private func rewrite(_ text: String) -> String {
    texts[text]
      ?? text.split(separator: " ", omittingEmptySubsequences: false)
      .map { texts[String($0)] ?? String($0) }
      .joined(separator: " ")
  }

  private func rewrite(_ value: Any) -> Any {
    switch value {
    case let text as String: rewrite(text)
    case let list as [Any]: list.map(rewrite)
    case let object as [String: Any]: object.mapValues(rewrite)
    default: value
    }
  }

  private mutating func collect(before: Any?, after: Any?) {
    switch (before, after) {
    case (let old as String, let new as String):
      if old != new {
        texts[old] = new
        collectWords(before: old, after: new)
      }
    case (let old as [Any], let new as [Any]):
      for (oldItem, newItem) in zip(old, new) {
        collect(before: oldItem, after: newItem)
      }
    case (let old as [String: Any], let new as [String: Any]):
      for (key, oldItem) in old {
        collect(before: oldItem, after: new[key])
      }
    default:
      break
    }
  }

  /// A text written again letter for letter keeps its words in place.
  private mutating func collectWords(before: String, after: String) {
    let oldWords = before.split(separator: " ", omittingEmptySubsequences: false)
    let newWords = after.split(separator: " ", omittingEmptySubsequences: false)

    guard oldWords.count == newWords.count else {
      return
    }

    for (old, new) in zip(oldWords, newWords) {
      let bare = Self.bare(String(old))
      let rewritten = Self.bare(String(new))

      if !bare.isEmpty, bare != rewritten, words[bare] == nil {
        words[bare] = rewritten
      }
    }
  }

  private static func json(_ step: LessonStep) -> Any? {
    guard let data = try? JSONEncoder().encode(step) else {
      return nil
    }

    return try? JSONSerialization.jsonObject(with: data)
  }
}
