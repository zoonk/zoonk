import Charts
import SwiftUI

/// The end state is the answer (which line, which way); a numeric check reads the new crossing.
struct LineCrossingCanvas: View {
  let context: ActivityCanvasContext
  let fields: LineCrossingFields

  /// How far the one moved line is, by its id; right or up is positive.
  @ActivityState private var offsets: [String: Double]
  @State private var chartWidth: CGFloat = 0
  @Environment(\.dynamicTypeSize) private var textSize
  @Environment(\.legibilityWeight) private var legibility

  init(context: ActivityCanvasContext, fields: LineCrossingFields) {
    self.context = context
    self.fields = fields
    let readsX =
      if case .numeric(_, _, _, _, _, _, let output) = context.check { output == "x" } else {
        false
      }
    _offsets = ActivityState(
      wrappedValue: LineCrossingModel.restoredOffsets(
        fields, answer: context.answer, readsX: readsX), "offsets")
  }

  private var axis: LineCrossingModel.Axis { fields.axis }

  private var isChecked: Bool {
    if case .checked = context.phase { return true }
    return false
  }

  private var realOffset: Double { fields.realOffset }

  private func line(_ field: LineCrossingFields.Line, _ offsets: [String: Double])
    -> LineCrossingModel.Line
  {
    LineCrossingModel.moved(LineCrossingModel.line(field), by: offsets[field.id] ?? 0, axis: axis)
  }

  private func crossing(_ offsets: [String: Double]) -> LineCrossingModel.Point {
    guard fields.lines.count == 2 else {
      return .init(x: 0, y: 0)
    }

    return LineCrossingModel.crossing(
      line(fields.lines[0], offsets), line(fields.lines[1], offsets))
  }

  private var isMoved: Bool { offsets.values.contains { $0 != 0 } }

  private var showsAnswer: Bool {
    let ids = Set(offsets.keys).union([fields.shift.line])
    let real = [fields.shift.line: realOffset]
    return isChecked && ids.contains { (offsets[$0] ?? 0) != (real[$0] ?? 0) }
  }

  var body: some View {
    let before = crossing([:])
    let after = crossing(offsets)
    let yChange = LineCrossingModel.change(before.y, after.y)
    let xChange = LineCrossingModel.change(before.x, after.x)

    ChartsCanvas {
      if context.use != .turn {
        LessonRichText(fields.change)
          .typeStyle(.smallPassage)
          .foregroundStyle(.mutedForeground)
      }

      chart(after: after, changes: changeText(yChange: yChange, xChange: xChange))

      FlowLayout(spacing: 16, alignment: .firstTextBaseline, rowSpacing: 4) {
        changeRow(fields.yLabel, change: isMoved ? yChange : .up)
        changeRow(fields.xLabel, change: isMoved ? xChange : .up)
      }
      .typeStyle(.body.weight(.medium))
      .opacity(isMoved ? 1 : 0)
      .accessibilityHidden(true)
    }
  }

  private func chart(after: LineCrossingModel.Point, changes: String) -> some View {
    let domain = LineCrossingModel.domain(fields)
    let shifted = fields.lines.first { $0.id == fields.shift.line }
    let before = crossing([:])
    let xs = guideTicks(
      after.x, ticks: ChartsAxis.ticks(domain.min.x...domain.max.x), span: domain.size.x)
    let yTicks = ChartsAxis.ticks(domain.min.y...domain.max.y)
    let ys = guideTicks(after.y, ticks: yTicks, span: domain.size.y)
    let units: (x: String?, y: String?) =
      if case .numeric(_, _, _, let unit, _, _, let output) = context.check {
        output == "x" ? (unit, nil) : (nil, unit)
      } else {
        (nil, nil)
      }
    let room = ChartsAxis.valueRoom(
      yTicks.map { ActivityNumberFormat.format($0, unit: units.y) }, textSize: textSize,
      legibility: legibility)

    return Chart {
      RuleMark(x: .value(verbatim: "x", domain.min.x))
        .foregroundStyle(Color(.foreground).opacity(0.4))
        .lineStyle(StrokeStyle(lineWidth: 1.5))
      RuleMark(y: .value(verbatim: "y", domain.min.y))
        .foregroundStyle(Color(.foreground).opacity(0.4))
        .lineStyle(StrokeStyle(lineWidth: 1.5))

      if isMoved {
        ForEach(fields.lines.filter { offsets[$0.id, default: 0] != 0 }) { field in
          segmentMarks(line(field, [:]), domain: domain, series: "before-\(field.id)")
            .foregroundStyle(Color.mutedForeground)
            .lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round, dash: [5, 5]))
        }
      }

      if showsAnswer, let shifted {
        segmentMarks(
          line(shifted, [shifted.id: realOffset]), domain: domain, series: "answer"
        )
        .foregroundStyle(Color.success)
        .lineStyle(StrokeStyle(lineWidth: 4, lineCap: .round, dash: [5, 5]))
      }

      ForEach(Array(fields.lines.enumerated()), id: \.element.id) { index, field in
        segmentMarks(line(field, offsets), domain: domain, series: field.id)
          .foregroundStyle(index == 0 ? Color.vizHighlight : Color.vizSecondary)
          .lineStyle(StrokeStyle(lineWidth: 3, lineCap: .round))
      }

      RuleMark(
        x: .value(verbatim: "x", after.x), yStart: .value(verbatim: "y", domain.min.y),
        yEnd: .value(verbatim: "y", after.y)
      )
      .foregroundStyle(Color(.foreground).opacity(0.6))
      .lineStyle(StrokeStyle(lineWidth: 1, dash: [2, 3]))
      RuleMark(
        xStart: .value(verbatim: "x", domain.min.x), xEnd: .value(verbatim: "x", after.x),
        y: .value(verbatim: "y", after.y)
      )
      .foregroundStyle(Color(.foreground).opacity(0.6))
      .lineStyle(StrokeStyle(lineWidth: 1, dash: [2, 3]))
    }
    .chartXScale(domain: domain.min.x...domain.max.x)
    .chartYScale(domain: domain.min.y...domain.max.y)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      chartWidth = $0
    }
    .chartPlotStyle { plot in
      plot.frame(height: min(280, max(240, (chartWidth * 280 / 448).rounded())) - 48).clipped()
    }
    .chartsXAxis(domain: domain.min.x...domain.max.x, choices: [xs, [after.x]]) {
      ActivityNumberFormat.format($0, unit: units.x)
    }
    .chartYAxis {
      ChartsAxis.values(ticks: ys, room: room) { ActivityNumberFormat.format($0, unit: units.y) }
    }
    .chartsMarksHidden()
    .chartOverlay { proxy in
      GeometryReader { geometry in
        if let plot = proxy.plotFrame.map({ geometry[$0] }) {
          let point = { (value: LineCrossingModel.Point) in
            CGPoint(
              x: plot.minX + (proxy.position(forX: value.x) ?? 0),
              y: plot.minY + (proxy.position(forY: value.y) ?? 0))
          }
          let segment = { (value: LineCrossingModel.Line) in
            let ends = LineCrossingModel.segment(value, domain: domain)
            return LineCrossingLabelLayout.Segment(from: point(ends.from), to: point(ends.to))
          }
          let names = fields.lines.enumerated().map { index, field in
            LineCrossingLabels.Item(
              id: field.id, text: Text(verbatim: field.label),
              segment: segment(line(field, offsets)),
              color: index == 0 ? .vizHighlight : .vizSecondary)
          }
          let beforeNames = fields.lines.filter { offsets[$0.id, default: 0] != 0 }.map { field in
            LineCrossingLabels.Item(
              id: "before-\(field.id)", text: Text("Before", tableName: "ActivitiesCharts"),
              segment: segment(line(field, [:])), color: .mutedForeground,
              isUpper: false, isOptional: true)
          }
          let revealed =
            shifted.flatMap { field -> LineCrossingLabels.Item? in
              guard showsAnswer else { return nil }
              return .init(
                id: "answer",
                text: Text(
                  "What happened", tableName: "ActivitiesCharts",
                  comment: "[chart-label] Labels the dashed line showing the actual movement."),
                segment: segment(line(field, [field.id: realOffset])), color: .successText,
                isUpper: false)
            }.map { [$0] } ?? []
          let slides = LineCrossingModel.slides(
            fields, plot: .init(x: plot.width, y: plot.height))
          let positions = zip(fields.lines, slides).map { field, slide in
            point(slide.at(offsets[field.id] ?? 0))
          }
          let isStill = context.use == .turn
          let handles = (isStill ? [] : positions).map { center in
            let radius = LineCrossingHandle.radius + LineCrossingHandle.stroke / 2
            return CGRect(
              x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)
          }
          let cross = point(after)
          let dot = LineCrossingDot.radius + 1
          let dots = (isMoved ? [cross, point(before)] : [cross]).map { center in
            CGRect(x: center.x - dot, y: center.y - dot, width: dot * 2, height: dot * 2)
          }
          LineCrossingLabels(
            items: names + beforeNames + revealed, shownCount: names.count + beforeNames.count,
            plot: plot,
            guides: [
              .init(from: CGPoint(x: cross.x, y: plot.maxY), to: cross),
              .init(from: CGPoint(x: plot.minX, y: cross.y), to: cross),
            ],
            obstacles: handles + dots
          )
          if !isStill {
            ForEach(Array(zip(fields.lines, slides).enumerated()), id: \.element.0.id) {
              index, pair in
              handle(
                pair.0, slide: pair.1, index: index, at: positions[index], point: point,
                changes: changes)
            }
          }
          if isMoved {
            LineCrossingDot(isBefore: true).position(point(before))
          }
          LineCrossingDot(isBefore: false).position(cross)
        }
      }
      .coordinateSpace(.named(ChartsPlot.space))
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: summary(changes: changes)))
    .chartsAxisTitles(x: fields.xLabel, y: fields.yLabel, room: room)
    .chartsPlotText()
  }

  private func guideTicks(_ value: Double, ticks: [Double], span: Double) -> [Double] {
    (ticks.filter { abs($0 - value) >= span * 0.12 } + [value]).sorted()
  }

  private func segmentMarks(
    _ line: LineCrossingModel.Line, domain: LineCrossingModel.Domain, series: String
  )
    -> some ChartContent
  {
    let segment = LineCrossingModel.segment(line, domain: domain)

    return ForEach([segment.from, segment.to], id: \.x) { point in
      LineMark(
        x: .value(verbatim: "x", point.x), y: .value(verbatim: "y", point.y),
        series: .value(verbatim: "line", series))
    }
  }

  private func handle(
    _ field: LineCrossingFields.Line, slide: LineCrossingModel.Slide, index: Int,
    at center: CGPoint,
    point: @escaping (LineCrossingModel.Point) -> CGPoint, changes: String
  ) -> some View {
    let offset = offsets[field.id] ?? 0

    return LineCrossingHandle(
      tint: index == 0 ? .vizHighlight : .vizSecondary, axis: axis
    )
    .chartsAdjustable(
      label: Text(
        "Move the line \(field.label)", tableName: "ActivitiesCharts"),
      value: [movedText(field, offset: offset), changes].joinedSentences(), isEnabled: !isChecked,
      drag: { location in
        let nearest = slide.nearest { stop in
          let spot = point(stop)
          return hypot(spot.x - location.x, spot.y - location.y)
        }
        if let nearest { move(field.id, to: nearest) }
      }
    ) { steps in
      let at = slide.offsets.firstIndex { $0 >= offset } ?? 0
      let next = min(max(at + steps, 0), slide.offsets.count - 1)
      move(field.id, to: slide.offsets[next])
    }
    .position(center)
  }

  /// Only one line moves at a time, so the answer names one line and one direction.
  private func move(_ id: String, to raw: Double) {
    let range = LineCrossingModel.range(fields.shift.amount)
    let offset = ChartsMath.snap(raw, min: range.min, max: range.max, step: range.step)
    let next = [id: offset]

    guard next != offsets else {
      return
    }

    offsets = next

    switch context.check {
    case .interaction:
      context.setAnswer(
        offset == 0
          ? nil
          : try? ActivityAnswer(
            encoding: LineShiftAnswer(
              curve: id, direction: LineCrossingModel.direction(of: offset, axis: axis))))
    case .numeric(_, _, _, _, _, _, let output):
      let point = crossing(next)
      context.setAnswer(.numeric(output == "x" ? point.x : point.y))
    default:
      break
    }
  }

  private func movedText(_ line: LineCrossingFields.Line, offset: Double) -> String {
    fields.movedText(line, offset: offset)
  }

  /// An axis's label is a name, not a sentence's subject, so each change is its label and a value.
  private func changeWords(_ axisLabel: String, _ change: LineCrossingModel.Change) -> String {
    switch change {
    case .up:
      String(
        localized: "\(axisLabel): up", table: "ActivitiesCharts",
        comment:
          "How a chart axis's value where two lines cross changed, like “Eggs sold: up”: the value went up, not a direction to move."
      )
    case .down:
      String(
        localized: "\(axisLabel): down", table: "ActivitiesCharts",
        comment:
          "How a chart axis's value where two lines cross changed, like “Eggs sold: down”: the value went down, not a direction to move."
      )
    case .same: String(localized: "\(axisLabel): no change", table: "ActivitiesCharts")
    }
  }

  /// Main's `toSentence`: VoiceOver reads each change as its own sentence, ended with the app
  /// language's full stop.
  private func sentence(_ text: String) -> String {
    if let last = text.last, ".!?…。！？".contains(last) {
      return text
    }

    let language = Locale(identifier: Bundle.main.preferredLocalizations.first ?? "en").language
    return text + (language.languageCode == .japanese ? "。" : ".")
  }

  private func changeText(yChange: LineCrossingModel.Change, xChange: LineCrossingModel.Change)
    -> String
  {
    [changeWords(fields.yLabel, yChange), changeWords(fields.xLabel, xChange)].map(sentence)
      .joinedSentences()
  }

  private func changeRow(_ label: String, change: LineCrossingModel.Change) -> some View {
    let symbol =
      switch change {
      case .same: "minus"
      case .up: "arrow.up"
      case .down: "arrow.down"
      }

    // Each reading holds the room of its longer move, so a drag never rewraps what's under it.
    return HStack(alignment: .firstTextBaseline, spacing: 6) {
      Image(systemName: symbol)
        .imageScale(.small)

      ZStack(alignment: .leading) {
        ForEach([LineCrossingModel.Change.up, .down], id: \.self) { each in
          Text(verbatim: changeWords(label, each)).hidden()
        }

        Text(verbatim: changeWords(label, change))
      }
    }
  }

  private func summary(changes: String) -> String {
    let lines = String(
      localized:
        "A chart of two lines, \(fields.lines.first?.label ?? "") and \(fields.lines.last?.label ?? ""), with \(fields.yLabel) against \(fields.xLabel).",
      table: "ActivitiesCharts")

    let state =
      isMoved
      ? fields.lines.map { movedText($0, offset: offsets[$0.id] ?? 0) } + [changes]
      : [
        String(
          localized: "Neither line has moved yet.", table: "ActivitiesCharts")
      ]

    return ([lines] + state).joinedSentences()
  }
}

private struct LineCrossingHandle: View {
  static let radius: CGFloat = 14
  static let stroke: CGFloat = 2.5

  let tint: Color
  let axis: LineCrossingModel.Axis

  var body: some View {
    let size = Self.radius * 2

    Circle()
      .fill(Color(.background))
      .overlay { Circle().stroke(tint, lineWidth: Self.stroke) }
      .overlay {
        Canvas { context, canvas in
          let (cx, cy, arm) = (canvas.width / 2, canvas.height / 2, 4.0)
          var path = Path()
          if axis == .horizontal {
            path.move(to: CGPoint(x: cx - 2, y: cy - arm))
            path.addLine(to: CGPoint(x: cx - 2 - arm, y: cy))
            path.addLine(to: CGPoint(x: cx - 2, y: cy + arm))
            path.move(to: CGPoint(x: cx + 2, y: cy - arm))
            path.addLine(to: CGPoint(x: cx + 2 + arm, y: cy))
            path.addLine(to: CGPoint(x: cx + 2, y: cy + arm))
          } else {
            path.move(to: CGPoint(x: cx - arm, y: cy - 2))
            path.addLine(to: CGPoint(x: cx, y: cy - 2 - arm))
            path.addLine(to: CGPoint(x: cx + arm, y: cy - 2))
            path.move(to: CGPoint(x: cx - arm, y: cy + 2))
            path.addLine(to: CGPoint(x: cx, y: cy + 2 + arm))
            path.addLine(to: CGPoint(x: cx + arm, y: cy + 2))
          }
          context.stroke(
            path, with: .color(tint),
            style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
        }
      }
      .frame(width: size, height: size)
      .frame(width: 44, height: 44)
      .contentShape(.circle)
  }
}

private struct LineCrossingDot: View {
  static let radius: CGFloat = 6

  let isBefore: Bool

  var body: some View {
    Circle()
      .fill(isBefore ? Color(.background) : Color(.foreground))
      .overlay {
        Circle().stroke(isBefore ? Color.mutedForeground : Color(.background), lineWidth: 2)
      }
      .frame(width: Self.radius * 2, height: Self.radius * 2)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

private struct LineCrossingLabels: View {
  struct Item: Identifiable, Sendable {
    let id: String
    let text: Text
    let segment: LineCrossingLabelLayout.Segment
    let color: Color
    var isUpper = true
    var isOptional = false
  }

  let items: [Item]
  let shownCount: Int
  let plot: CGRect
  let guides: [LineCrossingLabelLayout.Segment]
  let obstacles: [CGRect]

  var body: some View {
    LineCrossingNamesLayout(
      items: items, shownCount: shownCount, plot: plot, guides: guides, obstacles: obstacles
    ) {
      ForEach(items) { item in
        item.text
          .typeStyle(.meta.weight(.semibold))
          .foregroundStyle(item.color)
          .chartsLabelHalo()
          .clipped()
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private struct LineCrossingNamesLayout: Layout {
  let items: [LineCrossingLabels.Item]
  let shownCount: Int
  let plot: CGRect
  let guides: [LineCrossingLabelLayout.Segment]
  let obstacles: [CGRect]

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    CGSize(width: proposal.width ?? plot.maxX, height: proposal.height ?? plot.maxY)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let area = plot
    let labels = zip(items, subviews).enumerated().map { index, pair in
      let (item, view) = pair
      // The revealed name can wrap into the space between the names already shown.
      let width = index < shownCount ? area.width : area.width / 2
      return LineCrossingLabelLayout.Label(
        segment: item.segment,
        size: view.sizeThatFits(ProposedViewSize(width: max(1, width), height: nil)),
        isUpper: item.isUpper, isOptional: item.isOptional)
    }
    let boxes = LineCrossingLabelLayout.chart(
      shown: Array(labels.prefix(shownCount)), revealed: Array(labels.dropFirst(shownCount)),
      in: area, guides: guides, obstacles: obstacles)
    for (view, box) in zip(subviews, boxes) {
      guard let box else {
        view.place(at: .zero, proposal: .zero)
        continue
      }
      view.place(
        at: CGPoint(x: bounds.minX + box.minX, y: bounds.minY + box.minY), anchor: .topLeading,
        proposal: ProposedViewSize(width: box.width, height: box.height))
    }
  }
}

extension LineCrossingFields {
  /// Why a learner's move is wrong: the wrong line, or the right line moved the wrong way.
  func wrongMoveFeedback(_ offsets: [String: Double]) -> String? {
    guard let moved = offsets.first(where: { $0.value != 0 }) else {
      return feedback.wrongLine
    }

    guard moved.key == shift.line else {
      return feedback.wrongLine
    }

    return LineCrossingModel.direction(of: moved.value, axis: axis) == shift.direction
      ? nil : feedback.wrongDirection
  }

  func movedText(_ line: LineCrossingFields.Line, offset: Double) -> String {
    guard offset != 0 else {
      return String(
        localized: "\(line.label) hasn’t moved.", table: "ActivitiesCharts")
    }

    switch LineCrossingModel.direction(of: offset, axis: axis) {
    case .right:
      return String(
        localized: "\(line.label) moved right.", table: "ActivitiesCharts")
    case .left:
      return String(
        localized: "\(line.label) moved left.", table: "ActivitiesCharts")
    case .up:
      return String(
        localized: "\(line.label) moved up.", table: "ActivitiesCharts")
    case .down:
      return String(
        localized: "\(line.label) moved down.", table: "ActivitiesCharts")
    }
  }
}

/// Main's `LineCrossingExplain`, after a miss: which line really moved and which way, and why the
/// learner's move doesn't fit.
struct LineCrossingExplain: View {
  let fields: LineCrossingFields
  let checked: ActivityChecked

  var body: some View {
    let offsets = LineCrossingModel.restoredOffsets(fields, answer: checked.answer)

    VStack(alignment: .leading, spacing: 4) {
      if let shifted = fields.lines.first(where: { $0.id == fields.shift.line }) {
        Text(verbatim: fields.movedText(shifted, offset: fields.realOffset))
          .typeStyle(.body.weight(.semibold))
          .foregroundStyle(Color.successText)
      }

      if case .interaction = checked.content.check,
        let feedback = fields.wrongMoveFeedback(offsets)
      {
        LessonRichText(feedback)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
