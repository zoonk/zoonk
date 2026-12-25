import Charts
import SwiftUI

struct NumberLineFields: Decodable, Hashable, Sendable {
  struct Move: Decodable, Hashable, Sendable {
    let by: Double
    let label: String?
  }

  let label: String
  let min: Double
  let max: Double
  let moves: [Move]
  let start: Double
  let step: Double
  let unit: String?

  var stops: [Double] {
    moves.reduce(into: [start]) { stops, move in stops.append((stops.last ?? start) + move.by) }
  }

  var landing: Double { stops.last ?? start }

  /// Tick values from min to max; long lines label every other tick so labels never collide.
  var ticks: [(value: Double, isLabelled: Bool)] {
    let count = Int(((max - min) / step + 1e-9).rounded(.down))
    let values = (0...Swift.max(count, 0)).map { ChartsMath.clean(min + Double($0) * step) }
    let every = values.count > 13 ? 2 : 1

    return values.enumerated().map { index, value in
      (value, index % every == 0 || value == 0)
    }
  }
}

/// The dot's position is the numeric answer, and typing a number moves the dot.
struct NumberLineCanvas: View {
  let context: ActivityCanvasContext
  let fields: NumberLineFields

  @ActivityState("explored") private var explored: Double? = nil

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  /// Every jump is drawn once it's checked, and on a line that's only explored.
  private var showsMoves: Bool { isChecked || context.phase == .explore }

  private var position: Double {
    if context.phase == .explore { return fields.landing }
    let value = context.answer?.number ?? explored ?? fields.start
    return ChartsMath.clamp(value, fields.min, fields.max)
  }

  private var jumps: [(from: Double, to: Double, label: String)] {
    guard showsMoves else {
      return position == fields.start
        ? []
        : [
          (
            fields.start, position,
            ActivityNumberFormat.format(position - fields.start, signed: true)
          )
        ]
    }

    let stops = fields.stops

    return fields.moves.enumerated().map { index, move in
      (
        stops[index], stops[index + 1],
        move.label ?? ActivityNumberFormat.format(move.by, signed: true)
      )
    }
  }

  var body: some View {
    ChartsCanvas {
      Text(
        verbatim: fields.unit.map {
          String(
            localized: "\(fields.label) (\(String($0)))", table: "ActivitiesCharts")
        } ?? fields.label
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      chart

      ChartsReadout(text: equation)
        .accessibilityHidden(true)
    }
  }

  private var chart: some View {
    Chart {
      RuleMark(y: .value(verbatim: "line", 0))
        .foregroundStyle(.vizGrid)
        .lineStyle(StrokeStyle(lineWidth: 2))
    }
    .chartXScale(domain: fields.min...fields.max)
    .chartYScale(domain: 0...1)
    .chartYAxis(.hidden)
    .chartXAxis {
      AxisMarks(preset: .aligned, position: .bottom, values: fields.ticks.map(\.value)) { value in
        let isZero = value.as(Double.self) == 0
        AxisTick(length: isZero ? 12 : 6, stroke: StrokeStyle(lineWidth: isZero ? 2 : 1.5))
          .foregroundStyle(isZero ? Color(.foreground) : Color.mutedForeground)
        if let tick = value.as(Double.self),
          fields.ticks.contains(where: { $0.value == tick && $0.isLabelled })
        {
          let label = ActivityNumberFormat.format(tick)

          AxisValueLabel(centered: false, verticalSpacing: 16) {
            Text(verbatim: label)
              .typeWeight(tick == 0 ? .semibold : .regular)
              .foregroundStyle(tick == 0 ? Color(.foreground) : Color.mutedForeground)
          }
        }
      }
    }
    .chartsMarksHidden()

    .chartOverlay { proxy in
      GeometryReader { geometry in
        if let plot = proxy.plotFrame.map({ geometry[$0] }) {
          let x = { (value: Double) in plot.minX + (proxy.position(forX: value) ?? 0) }
          let baseline = plot.maxY

          Rectangle()
            .fill(.clear)
            .contentShape(.rect)
            .frame(width: plot.width, height: 44)
            .position(x: plot.midX, y: baseline)
            .gesture(
              SpatialTapGesture(coordinateSpace: .named(ChartsPlot.space)).onEnded { tap in
                place(proxy.value(atX: tap.location.x - plot.minX))
              },
              isEnabled: !showsMoves
            )
            .simultaneousGesture(
              DragGesture(coordinateSpace: .named(ChartsPlot.space))
                .onChanged { drag in
                  guard abs(drag.translation.width) > abs(drag.translation.height) else { return }
                  place(proxy.value(atX: drag.location.x - plot.minX))
                },
              isEnabled: !showsMoves
            )
            .accessibilityHidden(true)

          ForEach(Array(jumps.enumerated()), id: \.offset) { index, jump in
            NumberLineJump(
              from: x(jump.from), to: x(jump.to), baseline: baseline - 6, label: jump.label,
              color: !showsMoves || index % 2 == 1 ? .vizHighlight : .vizSecondary)
          }

          Circle()
            .fill(Color.vizSecondary)
            .overlay { Circle().stroke(Color(.background), lineWidth: 2) }
            .frame(width: 14, height: 14)
            .position(x: x(fields.start), y: baseline)
            .accessibilityHidden(true)

          NumberLineDot()
            .chartsAdjustable(
              label: Text(
                "Your answer on the number line", tableName: "ActivitiesCharts"),
              value: ActivityNumberFormat.format(position, unit: fields.unit),
              isEnabled: !showsMoves, drag: { place(proxy.value(atX: $0.x - plot.minX)) }
            ) { steps in
              place(position + Double(steps) * fields.step)
            }
            .position(x: x(position), y: baseline)

          if isChecked {
            Circle()
              .stroke(Color.success, lineWidth: 3)
              .frame(width: 28, height: 28)
              .position(x: x(fields.landing), y: baseline)
              .accessibilityHidden(true)
          }
        }
      }
      .coordinateSpace(.named(ChartsPlot.space))
    }
    .chartsPlotText()
    .frame(minHeight: 156)
    .padding(.top, 8)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: summary))
  }

  private func place(_ raw: Double?) {
    guard let raw else {
      return
    }

    let value = ChartsMath.snap(raw, min: fields.min, max: fields.max, step: fields.step)

    guard value != position else {
      return
    }

    explored = value
    context.setAnswer(.numeric(value))
  }

  private var equation: String {
    let values =
      showsMoves
      ? fields.moves.map(\.by) : (position == fields.start ? [] : [position - fields.start])

    guard !values.isEmpty else {
      return ActivityNumberFormat.format(fields.start)
    }

    let terms = values.map {
      "\($0 < 0 ? "\u{2212}" : "+") \(ActivityNumberFormat.format(abs($0)))"
    }
    let end = values.reduce(fields.start, +)

    return
      "\(([ActivityNumberFormat.format(fields.start)] + terms).joined(separator: " ")) = \(ActivityNumberFormat.format(end))"
  }

  private var summary: String {
    let line = String(
      localized:
        "A number line for \(fields.label) from \(ActivityNumberFormat.format(fields.min)) to \(ActivityNumberFormat.format(fields.max)). It starts at \(ActivityNumberFormat.format(fields.start, unit: fields.unit)), and your dot is at \(ActivityNumberFormat.format(position, unit: fields.unit)).",
      table: "ActivitiesCharts")

    guard showsMoves else {
      return line
    }

    let jumps = fields.moves.map { ActivityNumberFormat.format($0.by, signed: true) }.joined(
      separator: ", ")
    let landing = String(
      localized:
        "The jumps go \(jumps) and land at \(ActivityNumberFormat.format(fields.landing, unit: fields.unit)).",
      table: "ActivitiesCharts")

    return [line, landing].joinedSentences()
  }
}

private struct NumberLineJump: View {
  let from: CGFloat
  let to: CGFloat
  let baseline: CGFloat
  let label: String
  let color: Color

  var body: some View {
    let height = min(max(abs(to - from) * 0.45, 18), 64)
    let control = CGPoint(x: (from + to) / 2, y: baseline - 2 * height)
    let angle = atan2(baseline - control.y, to - control.x)
    let wing = { (side: CGFloat) in
      let wingAngle = angle + .pi + side * .pi / 6
      return CGPoint(x: to + 7 * cos(wingAngle), y: baseline + 7 * sin(wingAngle))
    }

    ZStack {
      Path { path in
        path.move(to: CGPoint(x: from, y: baseline))
        path.addQuadCurve(to: CGPoint(x: to, y: baseline), control: control)
        path.move(to: wing(-1))
        path.addLine(to: CGPoint(x: to, y: baseline))
        path.addLine(to: wing(1))
      }
      .stroke(color, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))

      Text(verbatim: label)
        .typeStyle(.body.weight(.semibold).monospacedDigit())
        .foregroundStyle(color)
        .fixedSize()
        .position(x: control.x, y: baseline - height - 7 - 8)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private struct NumberLineDot: View {
  var body: some View {
    ZStack {
      Circle().fill(Color.vizHighlightSoft).frame(width: 30, height: 30)
      Circle()
        .fill(Color.vizHighlight)
        .overlay { Circle().stroke(Color(.background), lineWidth: 2.5) }
        .frame(width: 20, height: 20)
    }
    .frame(width: 44, height: 44)
    .contentShape(.circle)
  }
}
