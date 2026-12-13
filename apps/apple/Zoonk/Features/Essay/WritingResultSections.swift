import SwiftUI

/// A graded written answer: with a scale, the range, its parts and the passage to rewrite; without
/// one, no total, the one change that helps most and a level per criterion. Then the text as sent,
/// its errors marked and listed (main's `WritingResultView`).
struct WritingResultSections: View {
  let grade: WritingResult
  let prompt: WritingPrompt
  let text: String
  var firstDraft: WritingResult?

  var body: some View {
    if let points = grade.points {
      WritingPointsSection(
        points: points, zeroReason: grade.zeroReason, errors: grade.errors.count,
        lines: grade.estimatedLines, prompt: prompt, text: text, firstDraft: firstDraft)
    } else if let zeroReason = grade.zeroReason {
      WritingZeroSection(reason: zeroReason, firstDraft: firstDraft)
    }

    if firstDraft != nil, grade.points == nil, grade.zeroReason == nil {
      SectionTitle(Text("After feedback", tableName: "Essay"))
    }
    WritingProgressSection(grade: grade)
    WritingNextStepSection(step: WritingNextStep(grade: grade, text: text), lines: prompt.lines)
    WritingCriteriaSection(grade: grade, prompt: prompt)
    WritingMarkedTextSection(grade: grade, lines: prompt.lines, text: text)
  }
}

/// The exam's rule that gives the answer a zero, in the notice's words, under its score in the
/// same row, as the next step's text reads (main's `ZeroRule`).
private struct WritingZeroRule: View {
  let reason: String

  var body: some View {
    Text(reason)
      .typeStyle(.reading)
  }
}

private struct WritingScoreHeading: View {
  let readout: PointsReadout
  let firstDraft: WritingResult?

  var body: some View {
    if let firstDraft {
      FlowLayout(spacing: 32, alignment: .bottom, rowSpacing: 12) {
        if firstDraft.points != nil || firstDraft.zeroReason != nil {
          VStack(alignment: .leading, spacing: 12) {
            Chip(Text("First draft", tableName: "Essay"))
            PointsReadout(
              range: firstDraft.points?.total ?? WritingRange(high: 0, low: 0),
              max: firstDraft.points?.max, decimals: firstDraft.points?.decimals)
          }
          .accessibilityElement(children: .combine)
        }
        VStack(alignment: .leading, spacing: 12) {
          Chip(Text("After feedback", tableName: "Essay"))
          readout
        }
        .accessibilityElement(children: .combine)
      }
      Text("Your estimate uses first drafts on new questions, before feedback.", tableName: "Essay")
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    } else {
      Chip(Text("Your answer", tableName: "Essay", comment: "Over a written answer's score"))
      VStack(alignment: .leading, spacing: 4) {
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
  let firstDraft: WritingResult?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        WritingScoreHeading(
          readout: PointsReadout(range: WritingRange(high: 0, low: 0)), firstDraft: firstDraft)
        WritingZeroRule(reason: reason)
      }
      .padding(.vertical, 4)
    }
  }
}

/// The total as a range on the question's scale, then what it's made of, so the parts never
/// contradict it.
private struct WritingPointsSection: View {
  let points: WritingResult.Points
  let zeroReason: String?
  let errors: Int
  /// The server's count; older results leave it to this device.
  let lines: Int?
  let prompt: WritingPrompt
  let text: String
  let firstDraft: WritingResult?

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        WritingScoreHeading(
          readout: PointsReadout(range: points.total, max: points.max, decimals: points.decimals),
          firstDraft: firstDraft)

        VStack(alignment: .leading, spacing: 6) {
          let part = prompt.partMinimum
          let sameScale = part?.max == points.max
          RangeBar(
            range: points.total, max: points.max,
            minimum: sameScale ? part?.share.map { $0 * points.max } : nil)

          if let part {
            if !sameScale, let minimum = part.points {
              let minimumLabel = WritingLabels.partPoints(minimum)
              Group {
                if let max = part.max {
                  Text(
                    "Minimum to pass the written test: \(minimumLabel) of \(WritingLabels.partPoints(max)) points in total",
                    tableName: "Essay")
                } else {
                  Text(
                    "Minimum to pass the written test: \(minimumLabel) points in total",
                    tableName: "Essay")
                }
              }
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
            } else if let share = part.share {
              let label = Text(
                "Minimum to pass the written test: \(WritingLabels.share(share)) of the points",
                tableName: "Essay")
              if sameScale {
                MinimumLegend(label)
              } else {
                label.typeStyle(.note).foregroundStyle(.mutedForeground)
              }
            }
          }
        }

        if let zeroReason {
          WritingZeroRule(reason: zeroReason)
        }
      }
      .padding(.vertical, 4)

      if zeroReason == nil {
        LabeledContent {
          Text(verbatim: WritingLabels.range(points.content, decimals: points.decimals))
            .typeStyle(.data)
            .foregroundStyle(Color(.foreground))
        } label: {
          Text("Content", tableName: "Essay")
        }

        LabeledContent {
          Text(verbatim: WritingLabels.deduction(points.deduction))
            .typeStyle(.data)
            .foregroundStyle(Color(.foreground))
        } label: {
          VStack(alignment: .leading, spacing: 2) {
            Text("Language errors", tableName: "Essay")
            FactSegments([errorCount, lineCount])
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
      }
    }
  }

  private var errorCount: String { WritingLabels.errors(errors) }

  /// The lines sent, against the question's limit when it has one.
  private var lineCount: String {
    let lines =
      self.lines
      ?? WritingLines.estimate(text, charactersPerLine: prompt.charactersPerLine)

    guard let limit = prompt.lines else {
      return String(
        localized: "about \(lines) lines", table: "Essay",
        comment: "An answer's estimated handwritten lines")
    }

    return String(
      localized: "about \(lines) of \(limit) lines", table: "Essay")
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

    if !isZeroed, !fixed.isEmpty || !persists.isEmpty {
      Section {
        if !fixed.isEmpty {
          FactSegments(facts: [
            .init(text: String(localized: "You improved", table: "Essay"), color: .successText),
            .init(text: names(fixed)),
          ])
        }
        if !persists.isEmpty {
          Text(
            "Still to work on: \(names(persists))", tableName: "Essay"
          )
          .foregroundStyle(.mutedForeground)
        }
      } header: {
        SectionTitle(
          Text("Since your last version", tableName: "Essay"))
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
        case .done:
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
        case .zero(let text, let zeroKind):
          if let zeroKind {
            card(title: Self.zeroTitle(zeroKind))
          } else {
            card(
              title: String(localized: "Answer the question asked", table: "Essay"),
              text: text.isEmpty
                ? String(localized: "Rewrite it following the rule above.", table: "Essay") : text)
          }
        case .criterion(let title, let text, let quote, let example):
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
        QuotedPassage(quote, accent: .warning)
      }

      if let text {
        Text(text)
          .typeStyle(.reading)
      }

      if let example {
        Text("For example: \(example)", tableName: "Essay", comment: "A rewrite example")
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
        localized: "Graders stop at line \(String($0)), so the rest isn't read.", table: "Essay")
    }
      ?? String(
        localized: "Graders stop at the line limit, so the rest isn't read.", table: "Essay")
  }

  /// A zeroed answer's step, by the rule it broke: the notice's rule shows above it, so the step is
  /// the one action, with no line restating it (main's `useZeroStepCopy`).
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
  var isItalic = true

  init(_ text: String, accent: Color = .border, isItalic: Bool = true) {
    self.text = text
    self.accent = accent
    self.isItalic = isItalic
  }

  var body: some View {
    Text(text)
      .italic(isItalic)
      .typeStyle(.body)
      .padding(.leading, 12)
      .overlay(alignment: .leading) {
        Rectangle().fill(accent).frame(width: 2)
      }
  }
}

private struct WritingCriteriaSection: View {
  let grade: WritingResult
  let prompt: WritingPrompt
  @State private var showsComments = false

  var body: some View {
    Section {
      ForEach(grade.criteria) { criterion in
        row(criterion)
      }

      Button {
        showsComments = true
      } label: {
        Text("See comments", tableName: "Essay")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
      .listRowSeparator(.hidden)
      .sheet(isPresented: $showsComments) {
        DetailsSheet(
          title: Text("Comments", tableName: "Essay", comment: "The criteria comments sheet")
        ) {
          ForEach(grade.criteria) { criterion in
            VStack(alignment: .leading, spacing: 6) {
              Text(criterion.name)
                .typeStyle(.rowTitle)
              if let quote = criterion.quote {
                QuotedPassage(quote)
                  .foregroundStyle(.mutedForeground)
              }
              Text(criterion.comment)
                .typeStyle(.reading)
            }
          }
        }
      }
    } header: {
      SectionTitle(Text("Criteria", tableName: "Essay")) {
        if isZeroed {
          Text(
            "not counted", tableName: "Essay",
            comment:
              "Beside the criteria of a written answer the exam scores zero for breaking one of its rules: the criteria don't count toward the score."
          )
        }
      }
    } footer: {
      if let footer {
        SectionFooter { Text(footer) }
      }
    }
  }

  /// The name wraps; the meter and its value end every row at one place, the value as wide as the
  /// widest, so the meters line up (main's `WritingCriteria`).
  private func row(_ criterion: WritingResult.Criterion) -> some View {
    let points = grade.points?.rows.first { $0.id == criterion.id }

    return AccessibilityStack(alignment: .center, spacing: 12, stackedSpacing: 6) {
      Text(criterion.name)
        .frame(maxWidth: .infinity, alignment: .leading)

      HStack(spacing: 10) {
        if let points {
          RowMeter(
            range: points.range ?? .init(high: points.earned, low: points.earned), max: points.max,
            muted: isZeroed
          )
          .frame(width: 64)
          valueColumn(score(points), widest: grade.points?.rows.map(score) ?? [])
            .typeStyle(.data)
            .foregroundStyle(isZeroed ? Color.mutedForeground : Color(.foreground))
        } else {
          LevelCells(level: criterion.level, muted: isZeroed)
          valueColumn(
            WritingLabels.level(criterion.level),
            widest: [.complete, .strong, .partial, .missing].map(WritingLabels.level)
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
      .fixedSize()
    }
    .accessibilityElement(children: .combine)
  }

  /// One value, trailing in a column as wide as the widest of its kind.
  private func valueColumn(_ value: String, widest: [String]) -> some View {
    ZStack(alignment: .trailing) {
      ForEach(Array(Set(widest)), id: \.self) { Text($0).hidden().accessibilityHidden(true) }
      Text(value)
    }
  }

  private func score(_ row: WritingResult.Row) -> String {
    String(
      localized:
        "\(WritingLabels.range(row.range ?? .init(high: row.earned, low: row.earned), decimals: decimals(row))) of \(WritingLabels.partPoints(row.max))",
      table: "Essay", comment: "A criterion's points, like '7.1 of 9.5'")
  }

  private func decimals(_ row: WritingResult.Row) -> Int? {
    row.decimals ?? grade.points?.decimals
  }

  /// A zeroed answer's criteria don't count, so they draw gray (main's `WritingCriteria`).
  private var isZeroed: Bool {
    grade.zeroReason != nil
  }

  private var footer: String? {
    if grade.points == nil, prompt.criteria.allSatisfy({ $0.points == nil }) {
      return nil
    }

    guard grade.points != nil else {
      let turnedBack = grade.nextStep?.kind == .short || grade.nextStep?.kind == .zero

      if turnedBack {
        return nil
      }

      return String(
        localized: "Graded by level. A points estimate isn't available for this answer yet.",
        table: "Essay")
    }

    return prompt.keySource == .notice
      ? String(
        localized: "Criteria and points from the exam notice.", table: "Essay")
      : String(
        localized:
          "Criteria and points from the exam notice. The answer key is ours, for practice.",
        table: "Essay")
  }
}

/// A criterion's points in ink: what's surely earned, then what may be, then the rest. Gray on a
/// zeroed answer, where they don't count.
private struct RowMeter: View {
  let range: WritingRange
  let max: Double
  let muted: Bool

  var body: some View {
    let low = Swift.max(0, Swift.min(1, range.low / max))
    let high = Swift.max(low, Swift.min(1, range.high / max))
    let ink = muted ? Color.mutedForeground.opacity(0.5) : Color(.foreground)

    MeterParts(
      parts: [
        low > 0 ? .init(weight: low, fill: .color(ink)) : nil,
        high > low ? .init(weight: high - low, fill: .color(ink.opacity(muted ? 0.4 : 0.3))) : nil,
        high < 1 ? .init(weight: 1 - high, fill: .track) : nil,
      ].compactMap { $0 }
    )
    .accessibilityHidden(true)
  }
}

/// Four cells, filled by how fully a criterion is met; gray on a zeroed answer.
private struct LevelCells: View {
  let level: WritingResult.Level
  let muted: Bool

  var body: some View {
    HStack(spacing: 2) {
      ForEach(0..<4, id: \.self) { index in
        RoundedRectangle(cornerRadius: 2, style: .continuous)
          .fill(
            index < WritingLabels.cells(level)
              ? (muted ? Color.mutedForeground.opacity(0.5) : Color.success) : Color.surface3
          )
          .frame(width: 8, height: 8)
      }
    }
    .accessibilityHidden(true)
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
