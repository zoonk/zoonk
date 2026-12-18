import SwiftUI

enum WritingCorrections {
  /// The walk shows this many, enough to see the kind of slip without a list to wade through.
  static let first = 5

  static var title: LocalizedStringResource {
    LocalizedStringResource(
      "Corrections", table: "Essay",
      comment:
        "The heading over the language errors of a written answer, each shown with its correction."
    )
  }

  /// What the corrections cost where the exam takes points for language, else how many there are.
  static func count(_ grade: WritingResult) -> String {
    if let points = grade.points, points.deduction.high > 0 {
      return WritingLabels.deduction(points.deduction)
    }

    return grade.errors.count.formatted(.number.locale(.appLanguage))
  }
}

/// Each language error struck through beside its correction, under its own name, in the order the
/// text has them. `first` shows that many and the rest a tap away, in place (main's
/// `WritingCorrectionList`).
struct WritingCorrectionList: View {
  let errors: [WritingResult.LanguageError]
  var first: Int?
  @Binding var showsAll: Bool

  var body: some View {
    let ordered = errors.sorted { $0.start < $1.start }
    let shown = showsAll || first == nil ? ordered : Array(ordered.prefix(first ?? 0))

    ForEach(Array(shown.enumerated()), id: \.offset) { _, error in
      row(error)
    }

    if shown.count < ordered.count {
      Button {
        showsAll = true
      } label: {
        Text(
          "Show all \(ordered.count)", tableName: "Essay",
          comment: "Shows every correction of a written answer, past the first few.")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
      .listRowSeparator(.hidden)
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

    return Text("\(correction) \(Text(verbatim: "(\(error.kind))"))")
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

  private var name: some View {
    Text(kind)
      .typeStyle(.meta)
      .capitalsLevel(.meta, with: .body)
      .foregroundStyle(.mutedForeground)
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
