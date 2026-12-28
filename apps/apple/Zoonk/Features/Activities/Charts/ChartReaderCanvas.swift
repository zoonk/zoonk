import Charts
import SwiftUI

struct ChartReaderFields: Decodable, Hashable, Sendable {
  struct Point: Decodable, Hashable, Sendable {
    let x: Double
    let y: Double
  }

  struct Span: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let label: String
    let from: Double
    let to: Double
  }

  enum Statistic: String, Decodable, Sendable {
    case change, percentChange, ratePerUnit
  }

  let points: [Point]
  let spans: [Span]
  let statistic: Statistic
  let xIsHour: Bool?
  let xLabel: String
  let yLabel: String
  let yUnit: String?

  func y(at x: Double) -> Double? {
    points.first { $0.x == x }?.y
  }

  /// Core's `measureSpan`: the change, percent change or rate across a span.
  func measure(_ span: Span) -> Double? {
    guard let start = y(at: span.from), let end = y(at: span.to) else {
      return nil
    }

    switch statistic {
    case .change: return end - start
    case .ratePerUnit: return (end - start) / (span.to - span.from)
    case .percentChange: return start == 0 ? nil : (end - start) / start * 100
    }
  }

  /// Years and other whole labels up to four digits read without a thousands separator.
  var hasPlainX: Bool {
    points.allSatisfy { $0.x.rounded() == $0.x && abs($0.x) < 10_000 }
  }
}

/// A line chart. Before the question the learner watches one of its spans measured (`preview`). Then
/// the span asked about is marked with what the line reads at each end, and working out the change
/// is theirs, so the measure waits for the check.
struct ChartReaderCanvas: View {
  let context: ActivityCanvasContext
  let fields: ChartReaderFields

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ActivityState("selected") private var selected: [String] = []
  /// The learner pressed to see a span measured, before their own.
  @State private var isMeasured = false

  /// Core's target: the span the check names, or the first when a number is asked of none.
  private var targetId: String? {
    switch context.check {
    case .numeric(_, _, _, _, _, _, let output): output ?? fields.spans.first?.id
    case .choice(_, let options, _, let output):
      output ?? (options.contains { $0.value != nil } ? fields.spans.first?.id : nil)
    default: nil
    }
  }

  /// The spans marked on the line.
  private var shownSpans: [ChartReaderFields.Span] {
    if context.preview {
      return isMeasured ? fields.spans.first { $0.id != targetId }.map { [$0] } ?? [] : []
    }
    // With one span asked about, it's already marked: finding it was never the work.
    if context.phase != .explore, let targetId {
      return fields.spans.filter { $0.id == targetId }
    }
    return fields.spans.filter { selected.contains($0.id) }
  }

  /// The ones whose change it also says.
  private var measuredSpans: [ChartReaderFields.Span] {
    let hides = context.phase == .answering && !context.preview && context.check?.asksNumber == true
    return hides || (context.phase == .answering && !context.preview && targetId != nil)
      ? [] : shownSpans
  }

  private var picksSpans: Bool {
    !context.preview && (context.phase == .explore || targetId == nil)
  }

  var body: some View {
    ChartsCanvas {
      chart

      if picksSpans { spanButtons }
    }
    .toolAction(
      context.preview && !isMeasured
        ? .init(
          title: LocalizedStringResource(
            "Show me", table: "ActivitiesCharts",
            comment:
              "Shows how something is measured on a chart, before the learner does the next one."),
          plays: true) : nil
    ) { withAnimation(reduceMotion ? nil : .snappy) { isMeasured = true } }
    .toolSaid(context.preview ? shownSpans.first.map(said) : nil)
  }

  private func said(_ span: ChartReaderFields.Span) -> ToolInBar.Said {
    .init(
      tone: .neutral,
      word: measureText(span).map { "\(span.label): \($0)" } ?? span.label,
      text: "\(amount(at: span.from)) → \(amount(at: span.to))")
  }

  private var spanButtons: some View {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 8)], spacing: 8) {
      ForEach(fields.spans) { span in
        Button {
          toggle(span.id)
        } label: {
          VStack(spacing: 2) {
            Text(verbatim: span.label)
            Text(verbatim: "\(amount(at: span.from)) → \(amount(at: span.to))")
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
          }
        }
        .buttonStyle(ChartsChoiceStyle(state: state(of: span)))
        .disabled(context.phase.isChecked)
        .accessibilityAddTraits(selected.contains(span.id) ? .isSelected : [])
        .accessibilityValue(
          Text(verbatim: measuredSpans.contains(span) ? measureText(span) ?? "" : ""))
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("Parts of the chart to measure", tableName: "ActivitiesCharts"))
  }

  /// With the decimals the reading was written with, so 10.01 → 10.04 doesn't read 10 → 10.
  private func amount(at x: Double) -> String {
    let value = fields.y(at: x) ?? 0
    let own = (0...6).first { Double(String(format: "%.\($0)f", value)) == value }
    let digits = max(own ?? 6, ActivityNumberFormat.displayDigits(value, unit: fields.yUnit))
    return ActivityNumberFormat.format(value, unit: fields.yUnit, digits: digits)
  }

  private func formatX(_ value: Double) -> String {
    guard fields.xIsHour == true else {
      return ActivityNumberFormat.format(value, grouping: !fields.hasPlainX)
    }
    return PlanDate.hour(value).lowercased(with: .appLanguage)
  }

  private var chart: some View {
    Chart {
      ForEach(shownSpans) { span in
        RectangleMark(
          xStart: .value(verbatim: "From", span.from), xEnd: .value(verbatim: "To", span.to)
        )
        .foregroundStyle(Color.vizSecondarySoft)
      }

      ForEach(fields.points, id: \.x) { point in
        LineMark(x: .value(fields.xLabel, point.x), y: .value(fields.yLabel, point.y))
          .foregroundStyle(.primary)
          .lineStyle(StrokeStyle(lineWidth: 2))
      }

      ForEach(shownSpans) { span in
        ForEach([span.from, span.to], id: \.self) { x in
          PointMark(x: .value(verbatim: "x", x), y: .value(verbatim: "y", fields.y(at: x) ?? 0))
            .foregroundStyle(.vizSecondary)
            .symbolSize(60)
            .annotation(
              position: readingSide(of: x, in: span),
              alignment: x == span.from ? .leading : .trailing,
              spacing: 4
            ) {
              // Measured, the change says it.
              if !measuredSpans.contains(span) {
                Text(verbatim: amount(at: x))
                  .typeStyle(.meta.weight(.semibold).monospacedDigit())
                  .foregroundStyle(Color(.foreground))
              }
            }
        }
      }

      ForEach(measuredSpans) { span in
        if let text = measureText(span) {
          PointMark(
            x: .value(verbatim: "x", (span.from + span.to) / 2),
            y: .value(verbatim: "y", max(fields.y(at: span.from) ?? 0, fields.y(at: span.to) ?? 0))
          )
          .opacity(0)
          .annotation(position: .top, spacing: 4) {
            Text(verbatim: text)
              .typeStyle(.meta.weight(.semibold).monospacedDigit())
              .foregroundStyle(.vizSecondary)
          }
        }
      }
    }
    .chartXScale(domain: xDomain)
    .chartYScale(domain: yDomain)
    .chartsXAxis(domain: xDomain, choices: fields.xIsHour == true ? hourTicks : nil, label: formatX)
    .chartYAxis {
      ChartsAxis.values(ticks: yTicks, label: formatY)
    }
    .frame(minHeight: 184)
    .accessibilityRepresentation { Text(verbatim: summary) }
    .chartsAxisTitles(x: fields.xLabel, y: fields.yLabel, values: yTicks.map(formatY))
    .chartsPlotText()
  }

  /// Off the line between them: over the higher end and under the lower one.
  private func readingSide(of x: Double, in span: ChartReaderFields.Span) -> AnnotationPosition {
    let other = x == span.from ? span.to : span.from
    return (fields.y(at: x) ?? 0) >= (fields.y(at: other) ?? 0) ? .top : .bottom
  }

  private var yTicks: [Double] {
    ChartsAxis.ticks(yDomain, count: 3)
  }

  private func formatY(_ value: Double) -> String {
    ActivityNumberFormat.format(value, compact: true)
  }

  private var hourTicks: [[Double]] {
    let hours = ChartsAxis.ticks(xDomain).filter { $0.rounded() == $0 }
    return [
      hours, hours.enumerated().compactMap { $0.offset.isMultiple(of: 2) ? $0.element : nil },
      Array(hours.prefix(1)),
    ]
  }

  private var xDomain: ClosedRange<Double> {
    (fields.points.first?.x ?? 0)...(fields.points.last?.x ?? 1)
  }

  private var yDomain: ClosedRange<Double> {
    ChartsMath.niceDomain(fields.points.map(\.y), includesZero: false)
  }

  private func state(of span: ChartReaderFields.Span) -> ChartsChoiceStyle.State {
    selected.contains(span.id) ? .selected : .plain
  }

  private func toggle(_ spanId: String) {
    if selected.contains(spanId) {
      selected.removeAll { $0 == spanId }
    } else {
      selected.append(spanId)
    }
  }

  /// A rate's unit is the numeric question's own ("clicks/second"); the chart doesn't name x's unit.
  private var rateUnit: String? {
    guard case .numeric(_, _, _, let unit, _, _, _) = context.check else {
      return nil
    }

    return unit
  }

  private func measureText(_ span: ChartReaderFields.Span) -> String? {
    guard let value = fields.measure(span) else {
      return nil
    }

    switch fields.statistic {
    case .percentChange:
      return ActivityNumberFormat.format(value, unit: "%", signed: true)
    case .change:
      return ActivityNumberFormat.format(value, unit: fields.yUnit, signed: true)
    case .ratePerUnit:
      return ActivityNumberFormat.format(value, unit: rateUnit)
    }
  }

  private var summary: String {
    let first = fields.points.first
    let last = fields.points.last
    let line = String(
      localized:
        "A line chart of \(fields.yLabel) by \(fields.xLabel), from \(ActivityNumberFormat.format(first?.y ?? 0, unit: fields.yUnit)) at \(formatX(first?.x ?? 0)) to \(ActivityNumberFormat.format(last?.y ?? 0, unit: fields.yUnit)) at \(formatX(last?.x ?? 0)).",
      table: "ActivitiesCharts")

    let ends = shownSpans.flatMap { span in
      [span.from, span.to].map { "\(formatX($0)): \(amount(at: $0))." }
    }

    let spans = measuredSpans.compactMap { span in
      measureText(span).map { change in
        String(
          localized: "\(span.label): \(change).", table: "ActivitiesCharts",
          comment: "A measured span on a chart, for VoiceOver")
      }
    }

    return ([line] + ends + spans).joinedSentences()
  }
}

extension ActivityCheck {
  /// Whether its answer is a number the drawing could give away.
  fileprivate var asksNumber: Bool {
    switch self {
    case .numeric: true
    case .choice(_, let options, _, _): options.contains { $0.value != nil }
    case .interaction, .explore: false
    }
  }
}
