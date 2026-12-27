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

  init(context: ActivityCanvasContext, fields: UnitCircleFields) {
    self.context = context
    self.fields = fields
    let target = Self.target(context.check, fields: fields)
    let angle = context.answer?.positions?["angle"] ?? fields.startAngle
    let start =
      context.answer?.kind == "revealed" || Self.answersTarget(context.answer, target, fields)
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

  /// A saved answer holds only the number the point gave. When it's the number the question's angle
  /// gives, a reopened circle stands at that angle, so it agrees with the checked answer.
  private static func answersTarget(
    _ answer: ActivityAnswer?, _ target: (degrees: Double, output: UnitCircleFields.Trig)?,
    _ fields: UnitCircleFields
  ) -> Bool {
    guard let number = answer?.number, let target,
      let value = fields.value(target.output, degrees: target.degrees)
    else { return false }
    return abs(value - number) < 1e-9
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
        $0, digits: context.isPractice ? context.roundedAnswer?.places ?? 2 : 2)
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

      HStack(alignment: .firstTextBaseline, spacing: 16) {
        Text(verbatim: angleText(degrees))
          .typeStyle(.readout)
        ForEach(fields.show, id: \.self) { trig in
          Text(verbatim: "\(trigName(trig)) \(valueText(fields.value(trig, degrees: degrees)))")
            .typeStyle(.body.weight(.medium).monospaced())
            .foregroundStyle(Self.color(trig))
        }
      }
      .accessibilityHidden(true)

      dial
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: summary))

      if fields.show.contains(where: { $0 != .tan }) {
        Text(
          "As the point turns", tableName: "ActivitiesCharts"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        waves
      }
    }
  }

  private var dial: some View {
    GeometryReader { geometry in
      let side = min(geometry.size.width, geometry.size.height)
      let radius = side / 2 - 28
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
    .aspectRatio(1, contentMode: .fit)
    .frame(maxWidth: 360)
    .frame(maxWidth: .infinity)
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

    if fields.show.contains(.tan), let tangent = fields.value(.tan, degrees: degrees),
      abs(tangent) < 4
    {
      let foot = CGPoint(x: center.x + radius, y: center.y)
      let top = CGPoint(x: foot.x, y: center.y - radius * tangent)
      canvas.stroke(
        line(foot, top), with: .style(Color.vizAccent),
        style: StrokeStyle(lineWidth: 4, lineCap: .round)
      )
      canvas.stroke(
        line(center, top), with: .style(Color.vizAccent.opacity(0.6)),
        style: StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
    }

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

  private var waves: some View {
    Chart {
      ForEach(fields.show.filter { $0 != .tan }, id: \.self) { trig in
        ForEach(Array(stride(from: 0.0, through: 360, by: 5)), id: \.self) { x in
          LineMark(
            x: .value(verbatim: "angle", x),
            y: .value(verbatim: "value", fields.value(trig, degrees: x) ?? 0),
            series: .value(verbatim: "wave", trig.rawValue)
          )
          .foregroundStyle(Self.color(trig))
        }

        PointMark(
          x: .value(verbatim: "angle", degrees),
          y: .value(verbatim: "value", fields.value(trig, degrees: degrees) ?? 0)
        )
        .foregroundStyle(Self.color(trig))
        .symbolSize(60)
      }

      RuleMark(x: .value(verbatim: "angle", degrees))
        .foregroundStyle(.mutedForeground.opacity(0.5))
        .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [2, 4]))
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
      AxisMarks(values: [-1, 0, 1]) { value in
        AxisGridLine().foregroundStyle(.vizGrid)
        AxisValueLabel {
          if let y = value.as(Double.self) {
            Text(verbatim: ActivityNumberFormat.format(y))
          }
        }
      }
    }
    .frame(minHeight: 140)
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
