import SwiftUI

struct GrammarTipSteps: View {
  let tip: GrammarTip
  var size = NumberedRowSize.lesson

  var body: some View {
    NumberedRows(tip.steps, size: size, divided: size == .lesson, numbered: tip.steps.count > 1) {
      step in
      GrammarTipStepLines(step: step, language: tip.language, size: size)
    }
  }
}

private struct GrammarTipStepLines: View {
  let step: GrammarTip.Step
  let language: String
  let size: NumberedRowSize

  var body: some View {
    LessonRichText(step.text)

    // Romanization reads the sentence, so it sits right under it, clear of the underline's ink.
    VStack(alignment: .leading, spacing: 4) {
      if let mistake = step.mistake {
        let changed = ChangedWords.of(answer: mistake, correct: step.sentence)

        VStack(alignment: .leading, spacing: 4) {
          CorrectionLine(
            parts: changed.answer, isRight: false,
            label: Text(
              "Wrong", tableName: "Player",
              comment:
                "[spoken-lead-in] A screen reader introduction to the wrong sentence a grammar tip crosses out, before its fix."
            ), language: language, style: sentenceStyle, size: size)
          CorrectionLine(
            parts: changed.correct, isRight: true,
            label: Text(
              "Correct version", tableName: "Player",
              comment:
                "[spoken-lead-in] A screen reader introduction to the fixed sentence under the wrong one."
            ), language: language, style: sentenceStyle, size: size)
        }
      } else {
        // Plain text from its parts, so a `$` or a `*` in the sentence stays what it is.
        Text(sentence)
          .typeStyle(sentenceStyle.weight(.medium))
          .handMarks(
            InlineMarks(
              underlining: step.parts.map { ($0.text, $0.mark == true) },
              hooks: Locale.Language(identifier: language).characterDirection != .rightToLeft))
      }

      if let romanization = step.romanization {
        Text(romanization)
          .typeStyle(size == .row ? .meta : .body)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
    }

    if let translation = step.translation {
      Text(RichTextTypography.keepingSpacedMarks(translation))
        .typeStyle(quietStyle)
        .foregroundStyle(.mutedForeground)
    }
  }

  private var sentence: AttributedString {
    var sentence = AttributedString(RichTextTypography.keepingSpacedMarks(step.sentence))
    sentence.languageIdentifier = language
    return sentence
  }

  private var sentenceStyle: TypeStyle {
    size == .row ? .body : .lessonText
  }

  private var quietStyle: TypeStyle {
    size == .row ? .meta : .lessonContext
  }
}
