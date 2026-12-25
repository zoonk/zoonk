import Charts
import SwiftUI

struct UnitCircleFields: Decodable, Hashable, Sendable {
  enum AngleUnit: String, Decodable, Sendable {
    case degrees, radians
  }

  enum Trig: String, Decodable, Hashable, Sendable, CaseIterable {
    case sin, cos, tan
  }

  let angleUnit: AngleUnit
  let frame: String
  let show: [Trig]
  let startAngle: Double

  func degrees(_ angle: Double) -> Double {
    angleUnit == .degrees ? angle : angle * 180 / .pi
  }

  /// Core's value at an angle in degrees; nil for a tangent that doesn't exist or a value the
  /// lesson doesn't show.
  func value(_ trig: Trig, degrees: Double) -> Double? {
    guard show.contains(trig) else {
      return nil
    }

    let radians = degrees * .pi / 180

    switch trig {
    case .sin: return ActivityExpression.sine(radians)
    case .cos: return ActivityExpression.cosine(radians)
    case .tan: return abs(cos(radians)) < 1e-9 ? nil : ActivityExpression.tangent(radians)
    }
  }
}

/// Mirrors main's `unit-circle-angle.ts`.
enum UnitCircleAngle {
  /// 5° when every angle the lesson names sits on it (so the check's angle can be reached), else 1°
  /// or half a degree.
  static func step(_ angles: [Double]) -> Double {
    [5.0, 1].first { step in
      angles.allSatisfy { abs($0 / step - ChartsMath.jsRound($0 / step)) < 1e-3 }
    } ?? 0.5
  }

  static func snap(_ degrees: Double, step: Double) -> Double {
    ChartsMath.snap(degrees, min: 0, max: 360, step: step)
  }

  /// A multiple of π people write, like "5π/6"; nil otherwise.
  static func piFraction(_ degrees: Double) -> String? {
    let turns = degrees / 180

    guard
      let denominator = [1, 2, 3, 4, 6, 12].first(where: { candidate in
        abs(turns * Double(candidate) - ChartsMath.jsRound(turns * Double(candidate))) < 1e-6
      })
    else {
      return nil
    }

    let numerator = Int(ChartsMath.jsRound(turns * Double(denominator)))

    if numerator == 0 {
      return "0"
    }

    let top = numerator == 1 ? "π" : "\(numerator)π"
    return denominator == 1 ? top : "\(top)/\(denominator)"
  }
}

/// With a numeric check, the value the check reads at the point's angle is the answer.
struct UnitCircleCanvas: View {
  let context: ActivityCanvasContext
  let fields: UnitCircleFields

  @ActivityState private var degrees: Double
  @ScaledMetric(relativeTo: .caption) private var waveHeight = 112

  init(context: ActivityCanvasContext, fields: UnitCircleFields) {
    self.context = context
    self.fields = fields
    let target = Self.target(context.check, fields: fields)
    let angle = context.answer?.positions?["angle"] ?? fields.startAngle
    let start =
      context.answer?.kind == "revealed"
      ? target?.degrees ?? fields.degrees(angle) : fields.degrees(angle)
    let step = UnitCircleAngle.step(target.map { [start, $0.degrees] } ?? [start])
    _degrees = ActivityState(wrappedValue: UnitCircleAngle.snap(start, step: step), "degrees")
  }

  private static func target(_ check: ActivityCheck?, fields: UnitCircleFields)
    -> (degrees: Double, output: UnitCircleFields.Trig)?
  {
    guard case .numeric(_, _, _, _, _, let inputs, let output) = check,
      let trig = fields.show.first(where: { $0.rawValue == output }) ?? fields.show.first
    else {
      return nil
    }

    let angle = inputs?.first { $0.name == "angle" }?.value ?? fields.startAngle
    return (fields.degrees(angle), trig)
  }

  private var target: (degrees: Double, output: UnitCircleFields.Trig)? {
    Self.target(context.check, fields: fields)
  }

  private var step: Double {
    let start = fields.degrees(fields.startAngle)
    return UnitCircleAngle.step(target.map { [start, $0.degrees] } ?? [start])
  }

  private func angleText(_ degrees: Double) -> String {
    if fields.angleUnit == .degrees {
      return ActivityNumberFormat.format(degrees, unit: "°")
    }

    return UnitCircleAngle.piFraction(degrees)
      ?? String(
        localized: "\(ActivityNumberFormat.format(degrees * .pi / 180)) rad",
        table: "ActivitiesCharts")
  }

  private func trigName(_ trig: UnitCircleFields.Trig) -> String {
    switch trig {
    case .sin:
      String(
        localized: "sin", table: "ActivitiesCharts")
    case .cos: String(localized: "cos", table: "ActivitiesCharts")
    case .tan: String(localized: "tan", table: "ActivitiesCharts")
    }
  }

  private func valueText(_ value: Double?) -> String {
    value.map {
      ActivityNumberFormat.format(
        $0, digits: context.isPractice ? context.roundedAnswer?.places ?? 2 : 2,
        rounding: .toNearestOrAwayFromZero)
    }
      ?? String(
        localized: "undefined", table: "ActivitiesCharts")
  }

  private static func color(_ trig: UnitCircleFields.Trig) -> Color {
    switch trig {
    case .sin: .vizHighlight
    case .cos: .vizSecondary
    case .tan: .vizAccent
    }
  }

  private var valueList: String {
    fields.show.map { "\(trigName($0)) = \(valueText(fields.value($0, degrees: degrees)))" }
      .joined(separator: ", ")
  }

  var body: some View {
    ChartsCanvas {
      LessonRichText(fields.frame)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)

      dial
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: summary))

      if fields.show.contains(where: { $0 != .tan }) {
        VStack(alignment: .leading, spacing: 12) {
          AccessibilityStack(spacing: 12) {
            Text(
              "As the point turns", tableName: "ActivitiesCharts"
            )
            .typeStyle(.note)
            .frame(maxWidth: .infinity, alignment: .leading)
            legend
          }
          .foregroundStyle(.mutedForeground)
          waves
        }
      }
    }
  }

  private var dial: some View {
    GeometryReader { geometry in
      let side = min(geometry.size.width, geometry.size.height)
      let radius = side * 0.34
      let center = CGPoint(x: geometry.size.width / 2, y: geometry.size.height / 2)
      let point = position(degrees, center: center, radius: radius)

      ZStack {
        Canvas { canvas, _ in
          draw(in: &canvas, center: center, radius: radius)
        }
        .contentShape(.rect)
        .gesture(
          SpatialTapGesture(coordinateSpace: .named(ChartsPlot.space)).onEnded { tap in
            turn(to: angle(of: tap.location, center: center))
          },
          isEnabled: !context.phase.isChecked)

        ChartsHandle(isEnabled: !context.phase.isChecked)
          .chartsAdjustable(
            label: Text(
              "Point on the circle", tableName: "ActivitiesCharts"),
            value: "\(angleText(degrees)). \(valueList)", isEnabled: !context.phase.isChecked,
            drag: { turn(to: angle(of: $0, center: center)) }
          ) { steps in
            turn(to: degrees + Double(steps) * (abs(steps) > 1 ? 45 / 10 : step))
          }
          .position(point)
      }
      .coordinateSpace(.named(ChartsPlot.space))
    }
    .chartsPlotText()
    // The circle and its waves are read together, so both fit over a phone's bar.
    .frame(height: 288)
  }

  /// Which wave is which.
  @ViewBuilder
  private var legend: some View {
    let waves = fields.show.filter { $0 != .tan }

    if waves.count > 1 {
      HStack(spacing: 12) {
        ForEach(waves, id: \.self) { trig in
          HStack(spacing: 6) {
            Capsule().fill(Self.color(trig)).frame(width: 12, height: 4)
            Text(verbatim: trigName(trig))
          }
        }
      }
      .typeStyle(.meta)
      .accessibilityHidden(true)
    }
  }

  private func position(_ degrees: Double, center: CGPoint, radius: CGFloat) -> CGPoint {
    let radians = degrees * .pi / 180
    return CGPoint(x: center.x + radius * cos(radians), y: center.y - radius * sin(radians))
  }

  /// The angle of a screen point around the center, counterclockwise from the right like on paper.
  private func angle(of point: CGPoint, center: CGPoint) -> Double {
    let degrees = atan2(center.y - point.y, point.x - center.x) * 180 / .pi
    return degrees < 0 ? degrees + 360 : degrees
  }

  private func turn(to raw: Double) {
    let next = UnitCircleAngle.snap(raw, step: step)

    guard next != degrees else {
      return
    }

    degrees = next

    if let target {
      if context.isPractice {
        context.setAnswer(
          .controls(["angle": fields.angleUnit == .degrees ? next : next * .pi / 180]))
        return
      }
      context.setAnswer(fields.value(target.output, degrees: next).map { .numeric($0) })
    }
  }

  private func draw(in canvas: inout GraphicsContext, center: CGPoint, radius: CGFloat) {
    let point = position(degrees, center: center, radius: radius)
    let line = { (from: CGPoint, to: CGPoint) in
      Path {
        $0.move(to: from)
        $0.addLine(to: to)
      }
    }

    canvas.stroke(
      line(
        CGPoint(x: center.x - radius - 12, y: center.y),
        CGPoint(x: center.x + radius + 12, y: center.y)), with: .style(Color.vizGrid),
      lineWidth: 1.5)
    canvas.stroke(
      line(
        CGPoint(x: center.x, y: center.y - radius - 12),
        CGPoint(x: center.x, y: center.y + radius + 12)), with: .style(Color.vizGrid),
      lineWidth: 1.5)
    canvas.stroke(
      Path(
        ellipseIn: CGRect(
          x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)),
      with: .style(.mutedForeground), lineWidth: 2)

    canvas.stroke(
      Path { path in
        path.addArc(
          center: center, radius: 22, startAngle: .zero, endAngle: .degrees(-degrees),
          clockwise: true)
      }, with: .style(.vizGrid), lineWidth: 1.5)

    canvas.stroke(line(center, point), with: .style(.primary), lineWidth: 2)

    if fields.show.contains(.cos) {
      canvas.stroke(
        line(center, CGPoint(x: point.x, y: center.y)), with: .style(Color.vizSecondary),
        style: StrokeStyle(lineWidth: 4, lineCap: .round))
    }

    if fields.show.contains(.sin) {
      canvas.stroke(
        line(CGPoint(x: point.x, y: center.y), point), with: .style(Color.vizHighlight),
        style: StrokeStyle(lineWidth: 4, lineCap: .round))
    }

    let tangentTop =
      fields.show.contains(.tan)
      ? fields.value(.tan, degrees: degrees).map { tangent in
        // A long tangent stops at the drawing's edge, and its value says how long it is.
        let limit = center.y - 12
        return CGPoint(
          x: center.x + radius, y: center.y - min(max(radius * tangent, -limit), limit))
      } : nil

    if let top = tangentTop {
      let foot = CGPoint(x: top.x, y: center.y)
      canvas.stroke(
        line(foot, top), with: .style(Color.vizAccent),
        style: StrokeStyle(lineWidth: 4, lineCap: .round)
      )
      canvas.stroke(
        line(center, top), with: .style(Color.vizAccent.opacity(0.6)),
        style: StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
    }

    drawReadings(
      in: canvas, center: center, radius: radius, point: point, tangentTop: tangentTop)

    if context.phase.isChecked, let target {
      let mark = position(target.degrees, center: center, radius: radius)
      canvas.stroke(
        Path(ellipseIn: CGRect(x: mark.x - 12, y: mark.y - 12, width: 24, height: 24)),
        with: .style(Color.success), lineWidth: 3)
      canvas.drawChartsLabel(
        Text(verbatim: angleText(target.degrees)).font(
          TypeStyle.meta.weight(.semibold).font(in: canvas.environment)
        ).foregroundStyle(
          Color.successText), at: CGPoint(x: mark.x, y: mark.y - 22))
    }
  }

  /// Each reading sits on the line it measures, in its color.
  private func drawReadings(
    in canvas: GraphicsContext, center: CGPoint, radius: CGFloat, point: CGPoint,
    tangentTop: CGPoint?
  ) {
    let resolve = { (text: String, style: TypeStyle, color: Color) in
      canvas.resolve(
        Text(verbatim: text).font(style.font(in: canvas.environment)).foregroundStyle(color))
    }
    let reading = { (trig: UnitCircleFields.Trig) in
      resolve(
        "\(trigName(trig)) = \(valueText(fields.value(trig, degrees: degrees)))",
        .body.weight(.semibold).monospacedDigit(), Self.color(trig))
    }
    var spots = UnitCircleSpots(
      bounds: canvas.clipBoundingRect, center: center, radius: radius, point: point,
      degrees: degrees)

    if context.phase.isChecked, let target {
      let mark = position(target.degrees, center: center, radius: radius)
      spots.taken.append(CGRect(x: mark.x - 24, y: mark.y - 32, width: 48, height: 44))
    }

    if let top = tangentTop {
      let label = reading(.tan)
      let size = label.measure(in: spots.bounds.size)
      let at = CGPoint(x: top.x - 8 - size.width / 2, y: top.y)
      canvas.drawChartsLabel(label, at: at)
      spots.take(size, at: at)
    }

    if fields.show.contains(.cos) {
      let label = reading(.cos)
      let at = CGPoint(
        x: (center.x + point.x) / 2, y: center.y + (point.y <= center.y ? 16 : -16))
      canvas.drawChartsLabel(label, at: at)
      spots.take(label.measure(in: spots.bounds.size), at: at)
    }

    if fields.show.contains(.sin) {
      let label = reading(.sin)
      let size = label.measure(in: spots.bounds.size)
      let at = spots.sine(size)
      canvas.drawChartsLabel(label, at: at)
      spots.take(size, at: at)
    }

    // Checked, the answer's own mark names the angle.
    if !context.phase.isChecked || target?.degrees != degrees {
      let label = resolve(
        angleText(degrees), .meta.weight(.semibold).monospacedDigit(), .mutedForeground)
      canvas.drawChartsLabel(label, at: spots.angle(label.measure(in: spots.bounds.size)))
    }
  }

  private func wave(_ trig: UnitCircleFields.Trig, _ name: String, through end: Double)
    -> some ChartContent
  {
    ForEach(Array(stride(from: 0.0, to: end, by: 5)) + [end], id: \.self) { x in
      LineMark(
        x: .value(verbatim: "angle", x),
        y: .value(verbatim: "value", fields.value(trig, degrees: x) ?? 0),
        series: .value(verbatim: "wave", "\(trig.rawValue) \(name)"))
    }
  }

  private var waves: some View {
    Chart {
      ForEach(fields.show.filter { $0 != .tan }, id: \.self) { trig in
        // The whole wave faintly, and in full what the point has drawn so far.
        wave(trig, "whole", through: 360)
          .foregroundStyle(Self.color(trig).opacity(0.4))
          .lineStyle(StrokeStyle(lineWidth: 2, dash: [2, 5]))
        wave(trig, "drawn", through: degrees)
          .foregroundStyle(Self.color(trig))
          .lineStyle(StrokeStyle(lineWidth: 2))

        PointMark(
          x: .value(verbatim: "angle", degrees),
          y: .value(verbatim: "value", fields.value(trig, degrees: degrees) ?? 0)
        )
        .foregroundStyle(Self.color(trig))
        .symbolSize(60)
      }

    }
    .chartXScale(domain: 0...360)
    .chartYScale(domain: -1...1)
    .chartsXAxis {
      AxisMarks(preset: .aligned, position: .bottom, values: [0, 90, 180, 270, 360]) { value in
        AxisGridLine().foregroundStyle(.vizGrid)
        if let x = value.as(Double.self) {
          ChartsAxis.bottomLabel(value: x) { Text(verbatim: angleText(x)) }
        }
      }
    }
    .chartYAxis {
      ChartsAxis.values(ticks: [-1, 0, 1], room: 28) { ActivityNumberFormat.format($0) }
    }
    .frame(height: waveHeight)
    .chartsMarksHidden()
    .chartsPlotText()
  }

  private var summary: String {
    var text = String(
      localized:
        "A circle of radius 1 with a point at \(angleText(degrees)). Its height is the sine and its sideways distance from the center is the cosine: \(valueList).",
      table: "ActivitiesCharts")

    if context.phase.isChecked, let target,
      case .numeric(_, let answer, _, _, _, _, _) = context.check
    {
      text +=
        " "
        + String(
          localized:
            "The question asks about \(angleText(target.degrees)), where \(trigName(target.output)) = \(valueText(answer)).",
          table: "ActivitiesCharts")
    }

    return text
  }
}

/// Finds room for the circle's readings: off its line, its axes and each other, and inside the
/// drawing.
private struct UnitCircleSpots {
  let bounds: CGRect
  let center: CGPoint
  let radius: CGFloat
  let point: CGPoint
  let degrees: Double
  var taken: [CGRect] = []

  private var isAbove: Bool { point.y <= center.y }
  private var side: CGFloat { point.x < center.x ? -1 : 1 }

  mutating func take(_ size: CGSize, at spot: CGPoint) {
    taken.append(rect(size, at: spot))
  }

  /// Beside the sine's line, or else past the point, as close to the line as there's room.
  func sine(_ size: CGSize) -> CGPoint {
    let middle = (center.y + point.y) / 2
    let edge = side < 0 ? center.x - bounds.minX : bounds.maxX - center.x
    let farthest = max(edge - size.width / 2, 0)
    let nearest = min(abs(point.x - center.x), farthest)
    let beside = stride(from: nearest + 16 + size.width / 2, through: farthest, by: 2).map {
      CGPoint(x: center.x + side * $0, y: middle)
    }
    let past = stride(from: 25 + size.height / 2, through: radius, by: 4).flatMap { rise in
      stride(from: nearest, through: farthest, by: 4).map { across in
        CGPoint(x: center.x + side * across, y: point.y + (isAbove ? -rise : rise))
      }
    }
    let spots = beside + past
    return spots.first { isClear(size, at: $0) && !crossesAxis(size, at: $0) }
      ?? past.first { bounds.contains(rect(size, at: $0)) } ?? CGPoint(x: point.x, y: middle)
  }

  /// Inside the angle where it fits, or else just past the radius.
  func angle(_ size: CGSize) -> CGPoint {
    let distances = stride(from: 38.0, to: Double(radius), by: 2)
    let widths = Array(stride(from: 2.0, to: max(degrees / 2, 2), by: 2))
    let turns: [Double] = [0] + widths.flatMap { [-$0, $0] }
    let inside = distances.flatMap { distance in
      turns.map { spot(distance: distance, degrees: degrees / 2 + $0) }
    }
    let past = distances.map { spot(distance: $0, degrees: degrees + 25) }
    let legs = [(center, point), (CGPoint(x: point.x, y: center.y), point)]

    return (inside + past).first { at in
      isClear(size, at: at) && !crossesAxis(size, at: at)
        && !legs.contains { Self.touches(rect(size, at: at).insetBy(dx: -4, dy: -4), $0) }
    } ?? spot(distance: 38, degrees: degrees + 25)
  }

  private func spot(distance: Double, degrees: Double) -> CGPoint {
    let radians = degrees * .pi / 180
    return CGPoint(
      x: center.x + distance * cos(radians), y: center.y - distance * sin(radians))
  }

  private func rect(_ size: CGSize, at spot: CGPoint) -> CGRect {
    CGRect(
      x: spot.x - size.width / 2, y: spot.y - size.height / 2, width: size.width,
      height: size.height)
  }

  private func isClear(_ size: CGSize, at spot: CGPoint) -> Bool {
    let box = rect(size, at: spot)
    let across = [abs(box.minX - center.x), abs(box.maxX - center.x)]
    let up = [abs(box.minY - center.y), abs(box.maxY - center.y)]
    let nearest = hypot(
      min(max(center.x, box.minX), box.maxX) - center.x,
      min(max(center.y, box.minY), box.maxY) - center.y)
    let farthest = hypot(across.max() ?? 0, up.max() ?? 0)
    let handle = hypot(
      min(max(point.x, box.minX), box.maxX) - point.x,
      min(max(point.y, box.minY), box.maxY) - point.y)

    return bounds.contains(box) && (farthest <= radius - 6 || nearest >= radius + 6)
      && handle >= 24 && !taken.contains { $0.insetBy(dx: -4, dy: -2).intersects(box) }
  }

  private func crossesAxis(_ size: CGSize, at spot: CGPoint) -> Bool {
    let box = rect(size, at: spot).insetBy(dx: -3, dy: -1)
    let reach = radius + 12
    return
      (box.minX < center.x && box.maxX > center.x && box.minY < center.y + reach
      && box.maxY > center.y - reach)
      || (box.minY < center.y && box.maxY > center.y && box.minX < center.x + reach
        && box.maxX > center.x - reach)
  }

  private static func touches(_ box: CGRect, _ line: (CGPoint, CGPoint)) -> Bool {
    stride(from: 0.0, through: 1, by: 0.02).contains { along in
      box.contains(
        CGPoint(
          x: line.0.x + (line.1.x - line.0.x) * along,
          y: line.0.y + (line.1.y - line.0.y) * along))
    }
  }
}
