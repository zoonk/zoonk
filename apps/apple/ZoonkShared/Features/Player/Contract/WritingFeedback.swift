import SwiftUI

extension ToolInBar.Said {
  /// The one thing to say about words with no right answer: what works in them or what to change.
  /// When nobody could read them, a good example takes its place.
  static func feedback(_ note: LessonStepResult.PracticeFeedback?, sample: String) -> Self {
    guard let note else {
      return .init(
        tone: .neutral,
        word: String(
          localized: "Example", table: "Activities", comment: "Sample answer for a writing task"),
        text: sample)
    }

    return note.kind == .strength
      ? .init(
        tone: .right,
        word: String(
          localized: "This works", table: "Activities",
          comment: "Over what works well in a text the learner wrote or said."),
        text: note.explanation)
      : .init(
        word: String(
          localized: "One thing to change", table: "Activities",
          comment: "Over the one thing to improve in a text the learner wrote or said."),
        text: note.explanation)
  }
}

extension LessonStepResult {
  /// What the learner wrote or said, with the words the feedback is about marked in it.
  func markedWords(_ text: String) -> AttributedString {
    var words = AttributedString(text)
    guard let note = practiceFeedback, let range = words.range(of: note.quote) else {
      return words
    }
    let color: Color = note.kind == .strength ? .success : .warning
    words[range].swiftUI.backgroundColor = color.opacity(0.15)
    words[range].swiftUI.underlineStyle = .single
    return words
  }
}
