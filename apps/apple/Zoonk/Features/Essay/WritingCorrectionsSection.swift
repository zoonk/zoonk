import SwiftUI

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
    WritingCorrectionRow(
      text: VerdictDiff.text(AnswerDiff.correct(error.quote, to: error.correction)),
      kind: error.kind
    )
    .layoutBlock(.readout)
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

/// The error's name sits beside the correction while its widest pair fits there, and under it
/// otherwise.
private struct WritingCorrectionRow: View {
  let text: AttributedString
  let kind: String

  @Environment(\.stacksContent) private var isStacked
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    Group {
      if isStacked {
        stacked
      } else {
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 16) {
            correction.frame(idealWidth: widestPiece)
            name.fixedSize()
          }

          stacked
        }
      }
    }
    .layoutStacks(isStacked)
  }

  private var stacked: some View {
    VStack(alignment: .leading, spacing: 4) {
      correction
      name
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private var correction: some View {
    AnswerDiffText(text: text)
      .typeStyle(.body)
      .wholeWords(of: text, in: .body)
  }

  @ViewBuilder private var name: some View {
    if !kind.isEmpty {
      Text(kind)
        .typeStyle(.meta)
        .capitalsLevel(.meta, with: .body)
        .foregroundStyle(.mutedForeground)
    }
  }

  private var widestPiece: CGFloat {
    LineBreaks.pieces(of: String(text.characters)).map { piece in
      ceil(
        TypeStyle.body.width(
          of: piece.trimmingCharacters(in: .whitespaces), dynamicTypeSize: dynamicTypeSize,
          legibility: legibility))
    }.max() ?? 0
  }
}
