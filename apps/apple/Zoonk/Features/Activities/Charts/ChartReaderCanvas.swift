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

  /// Core's `measureSpan`: the change, percent change or rate across a span; the first span when
  /// none is named.
  func measure(_ spanId: String?) -> Double? {
    let span = spanId.flatMap { id in spans.first { $0.id == id } } ?? spans.first

    guard let span, let start = y(at: span.from), let end = y(at: span.to) else {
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

/// A trend is read from the data instead of stated. Measuring a span marks it and its two readings;
/// the learner works out the change, so the measure itself waits for the check, typed or chosen.
/// Checked, only the asked span is measured; exploring, every span the learner picks is.
struct ChartReaderCanvas: View {
  let context: ActivityCanvasContext
  let fields: ChartReaderFields

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @ActivityState("selected") private var selected: [String] = []

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  /// Core's target: the span the check names, or the first when a number is asked of none.
  private var targetId: String? {
    switch context.check {
    case .numeric(_, _, _, _, _, _, let output): output ?? fields.spans.first?.id
    case .choice(_, let options, _, let output):
      output ?? (options.contains { $0.value != nil } ? fields.spans.first?.id : nil)
    default: nil
    }
  }

  private var shownSpans: [ChartReaderFields.Span] {
    fields.spans.filter { selected.contains($0.id) || (isChecked && $0.id == targetId) }
  }

  private var measuredSpans: [ChartReaderFields.Span] {
    switch context.phase {
    case .answering: []
    case .checked: shownSpans.filter { targetId == nil || $0.id == targetId }
    case .explore: shownSpans
    }
  }

  var body: some View {
    ChartsCanvas {
      chart

      LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 8)], spacing: 8) {
        ForEach(fields.spans) { span in
          Button {
            toggle(span.id)
          } label: {
            VStack(spacing: 2) {
              Text(verbatim: span.label)
              let measured = measuredSpans.contains(span)
              let endpoints = "\(amount(at: span.from)) → \(amount(at: span.to))"
              if dynamicTypeSize.isAccessibilitySize, let text = measureText(span) {
                ZStack {
                  Text(verbatim: endpoints)
                    .typeStyle(.meta)
                    .foregroundStyle(.mutedForeground)
                    .opacity(measured ? 0 : 1)
                    .accessibilityHidden(measured)
                  Text(verbatim: text)
                    .typeWeight(.semibold)
                    .foregroundStyle(.vizSecondary)
                    .opacity(measured ? 1 : 0)
                    .accessibilityHidden(!measured)
                }
              } else {
                Text(verbatim: endpoints)
                  .typeStyle(.meta)
                  .foregroundStyle(.mutedForeground)
              }
            }
          }
          .buttonStyle(ChartsChoiceStyle(state: state(of: span)))
          .disabled(isChecked)
          .accessibilityAddTraits(selected.contains(span.id) ? .isSelected : [])
          .accessibilityValue(
            Text(verbatim: measuredSpans.contains(span) ? measureText(span) ?? "" : ""))
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(
        Text("Parts of the chart to measure", tableName: "ActivitiesCharts")
      )
    }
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
    guard let value = fields.measure(span.id) else {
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

    let spans = measuredSpans.compactMap { span in
      measureText(span).map { change in
        String(
          localized: "\(span.label): \(change).", table: "ActivitiesCharts",
          comment: "A measured span on a chart, for VoiceOver")
      }
    }

    return ([line] + spans).joinedSentences()
  }
}
