import SwiftUI

/// What the learner answered, or the right answer, after the fact: the answer option's result
/// look, locked (main's `AnswerPair`).
struct MistakeAnswerRow: View {
  let answer: RichInline
  let isRight: Bool

  init(answer: RichInline, isRight: Bool) {
    self.answer = answer
    self.isRight = isRight
  }

  init(text: String, isRight: Bool, isLiteral: Bool) {
    self.init(
      answer: isLiteral ? RichInline(text: AttributedString(text)) : LessonRichText.typeset(text),
      isRight: isRight)
  }

  var body: some View {
    AnswerOption(
      isPicked: !isRight,
      result: isRight ? .right : .wrong,
      text: answer,
      action: nil
    )
    .accessibilityValue(Text("Your answer", tableName: "Practice"), isEnabled: !isRight)
  }
}
