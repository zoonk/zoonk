import SwiftUI

/// Each language error where it happened: the wrong word struck, the right one after it (main's
/// `WritingCorrections`).
struct WritingCorrectionsSection: View {
  let errors: [WritingResult.LanguageError]

  var body: some View {
    if !errors.isEmpty {
      Section {
        ForEach(Array(errors.enumerated()), id: \.offset) { _, error in
          row(error)
        }
      } header: {
        SectionTitle(
          Text(
            "Corrections", tableName: "Essay",
            comment:
              "The heading over the language errors of a written answer, each shown with its correction."
          )
        ) {
          Text(verbatim: errors.count.formatted(.number.locale(.appLanguage)))
        }
      }
    }
  }

  private func row(_ error: WritingResult.LanguageError) -> some View {
    AccessibilityStack(alignment: .firstTextBaseline, spacing: 16, stackedSpacing: 4) {
      AnswerDiffText(
        text: VerdictDiff.text(AnswerDiff.correct(error.quote, to: error.correction))
      )
      .typeStyle(.body)
      .frame(maxWidth: .infinity, alignment: .leading)
      .layoutPriority(1)

      if !error.kind.isEmpty {
        Text(error.kind)
          .typeStyle(.meta)
          .capitalsLevel(.meta, with: .body)
          .foregroundStyle(.mutedForeground)
          .fixedSize(horizontal: error.kind.count <= 20, vertical: false)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken(error))
  }

  private func spoken(_ error: WritingResult.LanguageError) -> Text {
    let correction = Text(
      "You wrote “\(error.quote)”. Correct: “\(error.correction)”", tableName: "Essay",
      comment:
        "Read by screen readers for one correction of a written answer: what the learner wrote, then the corrected passage."
    )

    return error.kind.isEmpty
      ? correction : Text("\(correction) \(Text(verbatim: "(\(error.kind))"))")
  }
}
