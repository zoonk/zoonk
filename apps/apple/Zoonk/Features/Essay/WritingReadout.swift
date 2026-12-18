import SwiftUI

struct WritingResultSections: View {
  let grade: WritingResult
  let prompt: WritingPrompt
  let text: String
  var question: WritingQuestion?
  var firstDraft: WritingResult?
  var goalId: String?
  /// Right after grading, when the learner hasn't seen yet where the answer stays.
  var isFresh = true
  /// The folded rows the learner opened, kept above what a resize draws again.
  @Binding var opened: Set<String>

  var body: some View {
    let step = WritingNextStep(grade: grade, text: text)

    if let points = grade.points {
      WritingPointsSection(points: points, grade: grade, prompt: prompt, firstDraft: firstDraft)
    } else if let zeroReason = grade.zeroReason {
      WritingZeroSection(reason: zeroReason, quote: grade.zeroQuote, firstDraft: firstDraft)
    }

    WritingProgressSection(grade: grade)
    // When only corrections cost points, they're the next step: they come before the criteria.
    if step == .corrections {
      WritingCorrectionsSection(errors: grade.errors)
    } else {
      WritingNextStepSection(step: step, lines: prompt.lines)
    }
    WritingCriteriaSection(grade: grade, step: step)
    if step != .corrections {
      WritingCorrectionsSection(errors: grade.errors)
    }
    WritingClosingSection(
      grade: grade, prompt: prompt, text: text, question: question, goalId: goalId,
      isFresh: isFresh, opened: $opened)
  }
}

private struct WritingZeroRule: View {
  let reason: String
  let quote: String?

  var body: some View {
    Text(reason)
      .typeStyle(.reading)

    if let quote {
      QuotedPassage(quote, style: .reading)
        .foregroundStyle(.mutedForeground)
    }
  }
}

private struct WritingScoreHeading: View {
  let readout: PointsReadout
  let firstDraft: WritingResult?

  var body: some View {
    if let firstDraft, firstDraft.points != nil || firstDraft.zeroReason != nil {
      FlowLayout(spacing: 32, alignment: .bottom, rowSpacing: 24) {
        VStack(alignment: .leading, spacing: 12) {
          Chip(Text("First draft", tableName: "Essay"))
          PointsReadout(
            range: firstDraft.points?.total ?? WritingRange(high: 0, low: 0),
            max: firstDraft.points?.max, decimals: firstDraft.points?.decimals)
        }
        .accessibilityElement(children: .combine)
        VStack(alignment: .leading, spacing: 12) {
          Chip(Text("After feedback", tableName: "Essay"))
          readout
        }
        .accessibilityElement(children: .combine)
      }
    } else {
      VStack(alignment: .leading, spacing: 2) {
        readout
        Text("Estimated score", tableName: "Essay")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
    }
  }
}

/// An answer graded in levels that breaks one of the exam's zero rules: the zero, then the rule in
/// the notice's words. With no scale, the zero stands alone (main's `ZeroHeader`).
private struct WritingZeroSection: View {
  let reason: String
  let quote: String?
  let firstDraft: WritingResult?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        WritingScoreHeading(
          readout: PointsReadout(range: WritingRange(high: 0, low: 0)), firstDraft: firstDraft
        )
        .layoutBlock(.readout)
        WritingZeroRule(reason: reason, quote: quote)
      }
      .padding(.vertical, 4)
    }
  }
}

/// The total as a range on the question's scale, then what it's made of, so the parts never
/// contradict it.
private struct WritingPointsSection: View {
  let points: WritingResult.Points
  let grade: WritingResult
  let prompt: WritingPrompt
  let firstDraft: WritingResult?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        WritingScoreHeading(
          readout: PointsReadout(range: points.total, max: points.max, decimals: points.decimals),
          firstDraft: firstDraft
        )
        .layoutBlock(.readout)

        VStack(alignment: .leading, spacing: 6) {
          let part = prompt.partMinimum
          let sameScale = part?.max == points.max
          RangeBar(
            range: points.total, max: points.max,
            minimum: sameScale ? part?.share.map { $0 * points.max } : nil)

          if let part {
            let label = Text(
              verbatim: [prompt.part, minimumText(part.minimum, max: part.max)].compactMap(\.self)
                .joinedFacts())
            if sameScale {
              MinimumLegend(label)
            } else {
              label.typeStyle(.note).foregroundStyle(.mutedForeground)
            }
          }
        }

        if let zeroReason = grade.zeroReason {
          WritingZeroRule(reason: zeroReason, quote: grade.zeroQuote)
        }
      }
      .padding(.vertical, 4)
      // The breakdown's rows meet the score with no line, as on main: only the rows are split.
      .listRowSeparator(.hidden, edges: .bottom)

      if grade.zeroReason == nil, points.deduction.high > 0 {
        scoreRow(
          Text("Content", tableName: "Essay"),
          value: WritingLabels.range(points.content, decimals: points.decimals)
        )
        .listRowSeparator(.hidden, edges: .top)
        scoreRow(
          Text("Language errors", tableName: "Essay"),
          value: WritingLabels.deduction(points.deduction))
      }
    }
  }

  private func scoreRow(_ label: Text, value: String) -> some View {
    AccessibilityStack(alignment: .firstTextBaseline, spacing: 16, stackedSpacing: 4) {
      label
        .layoutPart(.label, text: label)
        .frame(maxWidth: .infinity, alignment: .leading)
      Text(verbatim: value)
        .layoutPart(.value)
        .typeStyle(.data)
        .capitalsLevel(.data, with: .body)
    }
    .layoutRow(.listGroup)
    .accessibilityElement(children: .combine)
  }
}

/// A range of points on its scale: what's surely earned, then what may be, then the rest. With
/// nothing measured there is nothing to draw, so the words beside it say so.
struct RangeBar: View {
  let range: WritingRange?
  let max: Double
  var minimum: Double?

  var body: some View {
    if let range {
      let low = Swift.max(0, Swift.min(1, range.low / max))
      let high = Swift.max(low, Swift.min(1, range.high / max))

      MeterParts(
        parts: [
          low > 0 ? .init(weight: low, fill: .color(.success)) : nil,
          high > low ? .init(weight: high - low, fill: .color(.success.opacity(0.4))) : nil,
          high < 1 ? .init(weight: 1 - high, fill: .track) : nil,
        ].compactMap { $0 }
      )
      .overlay {
        if let minimum { MeterTick(share: minimum / max) }
      }
      .accessibilityHidden(true)
    }
  }
}

/// What a rewrite changed, by criterion: only after a second version.
private struct WritingProgressSection: View {
  let grade: WritingResult

  private func names(_ ids: [String]) -> String {
    ids.map { id in grade.criteria.first { $0.id == id }?.name ?? id }
      .formatted(.list(type: .and))
  }

  var body: some View {
    let fixed = grade.progress?.fixed ?? []
    let persists = grade.progress?.persists ?? []
    // A zeroed answer's one step is the rule it broke, not a criterion still short.
    let isZeroed = grade.zeroReason != nil || grade.nextStep?.kind == .zero

    if !isZeroed, !grade.isUmbrella, !fixed.isEmpty || !persists.isEmpty {
      Section {
        if !fixed.isEmpty {
          FactSegments(facts: [
            .init(text: String(localized: "You improved", table: "Essay"), color: .successText),
            .init(text: names(fixed)),
          ])
          .layoutBlock(.readout)
        }
        if !persists.isEmpty {
          Text(
            "Still to work on: \(names(persists))", tableName: "Essay"
          )
          .layoutBlock(.readout)
          .foregroundStyle(.mutedForeground)
        }
      }
    }
  }
}

/// The one thing to work on: the same card for every rubric's result. With nothing left, the
/// card says so, with no chip, since there's no step.
private struct WritingNextStepSection: View {
  let step: WritingNextStep
  let lines: Int?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        switch step {
        case .done, .corrections:
          PageHeader(
            LocalizedStringResource(
              "Nothing left to work on", table: "Essay", comment: "Full marks"),
            supporting: Text("Every criterion is complete.", tableName: "Essay"))
        case .limit:
          card(title: limitTitle, text: limitText)
        case .short:
          card(
            title: String(localized: "Write a longer answer", table: "Essay"),
            text: String(
              localized: "This answer is too short to grade. Add more and send it again.",
              table: "Essay"))
        case .zero(let text, let zeroKind, let example):
          if let zeroKind {
            card(
              title: Self.zeroTitle(zeroKind), text: text.isEmpty ? nil : text, example: example)
          } else {
            card(
              title: String(localized: "Answer the question asked", table: "Essay"),
              text: text.isEmpty
                ? String(localized: "Rewrite it following the rule above.", table: "Essay") : text)
          }
        case .criterion(_, let title, let text, let quote, let example):
          card(
            title: title
              ?? String(
                localized: "What to rewrite", table: "Essay"),
            text: text, quote: quote, example: example)
        }
      }
      .padding(.vertical, 4)
    }
  }

  @ViewBuilder
  private func card(
    title: String, text: String? = nil, quote: String? = nil, example: String? = nil
  )
    -> some View
  {
    PageHeader(
      title,
      chip: Chip(Text("Next step", tableName: "Essay", comment: "The one thing to work on next")))

    VStack(alignment: .leading, spacing: 20) {
      if let quote {
        QuotedPassage(quote, accent: .warning, style: .reading)
      }

      if let text {
        Text(text)
          .typeStyle(.reading)
      }

      if let example {
        Text(WritingLabels.example(example))
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  private var limitTitle: String {
    lines.map { String(localized: "Fit it in \(String($0)) lines", table: "Essay") }
      ?? String(localized: "Fit it in the line limit", table: "Essay")
  }

  private var limitText: String {
    lines.map {
      String(
        localized: "Graders stop at line \(String($0)), so the rest isn’t read.", table: "Essay")
    }
      ?? String(
        localized: "Graders stop at the line limit, so the rest isn’t read.", table: "Essay")
  }

  /// A zeroed answer's step, by the rule it broke: the one action, since the notice's rule shows
  /// above it (main's `useZeroStepTitle`).
  private static func zeroTitle(_ kind: WritingResult.ZeroKind) -> String {
    switch kind {
    case .blank:
      String(localized: "Write an answer", table: "Essay")
    case .offTopic:
      String(localized: "Answer the question asked", table: "Essay")
    case .wrongForm:
      String(
        localized: "Write it in the form asked", table: "Essay",
        comment:
          "The next step of a written answer zeroed for being in the wrong form, such as a list where an essay was asked."
      )
    case .tooFewLines:
      String(
        localized: "Reach the minimum length", table: "Essay",
        comment:
          "The next step of a written answer zeroed for being shorter than the exam's minimum number of lines."
      )
    case .copiedSupport:
      String(localized: "Use your own words", table: "Essay")
    case .identification:
      String(localized: "Leave out anything that identifies you", table: "Essay")
    }
  }
}

/// A passage of the learner's text, set off by a bar in its color.
struct QuotedPassage: View {
  let text: String
  let accent: Color
  let isItalic: Bool
  let style: TypeStyle

  init(
    _ text: String, accent: Color = .border, isItalic: Bool = true, style: TypeStyle = .body
  ) {
    self.text = text
    self.accent = accent
    self.isItalic = isItalic
    self.style = style
  }

  var body: some View {
    Text(text)
      .italic(isItalic)
      .typeStyle(style)
      .padding(.leading, 12)
      .overlay(alignment: .leading) {
        Rectangle().fill(accent).frame(width: 2)
      }
  }
}

/// The tick's legend under a meter, marked as the tick is.
struct MinimumLegend: View {
  let text: Text

  init(_ text: Text) {
    self.text = text
  }

  @ScaledMetric(relativeTo: .footnote) private var tick = 14.0

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Capsule()
        .fill(Color(.foreground))
        .frame(width: 2, height: tick)
        .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 }
        .accessibilityHidden(true)
      text
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}
