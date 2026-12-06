import Foundation
import ZoonkAPI

/// The texts a screen reads differently in its fresh copy (the lesson in its other alphabet), to
/// write what the learner picked from it the new way: a tile, a pattern table's ending, a pair.
struct ScreenTextRewrites {
  private var texts: [String: String] = [:]

  init(from shown: [String: LessonStep], to fresh: [LessonStep]) {
    for step in fresh {
      guard let before = shown[step.id], before != step else {
        continue
      }

      collect(before: Self.json(before), after: Self.json(step))
    }
  }

  var isEmpty: Bool { texts.isEmpty }

  /// What the learner typed or said is their own and keeps its letters.
  func rewrite(_ answer: LessonAnswer) -> LessonAnswer {
    switch answer {
    case .typedAnswer, .spokenAnswer, .unsupported:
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

  func rewrite(_ result: LessonStepResult) -> LessonStepResult {
    var rewritten = result
    rewritten.answerText = result.answerText.map(rewrite)
    rewritten.correctAnswer = result.correctAnswer.map(rewrite)
    return rewritten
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

  private static func json(_ step: LessonStep) -> Any? {
    guard let data = try? JSONEncoder().encode(step) else {
      return nil
    }

    return try? JSONSerialization.jsonObject(with: data)
  }
}
