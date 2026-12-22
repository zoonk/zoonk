import Foundation

public struct LineCrossingFields: Decodable, Hashable, Sendable {
  public struct Line: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    public let intercept: Double
    public let slope: Double
  }

  public enum Direction: String, Codable, Hashable, Sendable {
    case left, right, up, down
  }

  public struct Shift: Decodable, Hashable, Sendable {
    public let amount: Double
    public let direction: Direction
    public let line: String
  }

  public struct Feedback: Decodable, Hashable, Sendable {
    public let wrongDirection: String
    public let wrongLine: String
  }

  public let change: String
  public let feedback: Feedback
  public let lines: [Line]
  public let shift: Shift
  public let xLabel: String
  public let yLabel: String

  public var axis: LineCrossingModel.Axis { LineCrossingModel.axis(of: shift.direction) }

  public var realOffset: Double {
    LineCrossingModel.offset(shift.amount, toward: shift.direction)
  }
}

/// The interaction answer: which line moved and which way (core's `curveShift`).
public struct LineShiftAnswer: Codable, Hashable, Sendable {
  public var kind = "curveShift"
  public let curve: String
  public let direction: LineCrossingFields.Direction

  public init(kind: String = "curveShift", curve: String, direction: LineCrossingFields.Direction) {
    self.kind = kind
    self.curve = curve
    self.direction = direction
  }
}

/// Mirrors main's `line-crossing-model.ts` and core's `shiftLine`/`crossing`: lines y = a + b·x.
public enum LineCrossingModel {
  public struct Line: Hashable, Sendable {
    public var intercept: Double
    public var slope: Double

    public init(intercept: Double, slope: Double) {
      self.intercept = intercept
      self.slope = slope
    }

    public func y(at x: Double) -> Double { intercept + slope * x }
  }

  public struct Point: Hashable, Sendable {
    public let x: Double
    public let y: Double

    public init(x: Double, y: Double) {
      self.x = x
      self.y = y
    }
  }

  public enum Axis: Sendable {
    case horizontal, vertical
  }

  public static func axis(of direction: LineCrossingFields.Direction) -> Axis {
    direction == .left || direction == .right ? .horizontal : .vertical
  }

  public static func offset(_ amount: Double, toward direction: LineCrossingFields.Direction)
    -> Double
  {
    direction == .right || direction == .up ? amount : -amount
  }

  public static func restoredOffsets(
    _ fields: LineCrossingFields, answer: ActivityAnswer?, readsX: Bool = false
  ) -> [String: Double] {
    if answer?.kind == "numeric", let value = answer?.number, fields.lines.count == 2 {
      let point = realCrossing(fields)
      return abs(value - (readsX ? point.x : point.y)) < 1e-9
        ? [fields.shift.line: fields.realOffset] : [:]
    }
    guard let shift = try? answer?.decode(as: LineShiftAnswer.self) else {
      return [:]
    }

    return [shift.curve: offset(fields.shift.amount, toward: shift.direction)]
  }

  public static func direction(of offset: Double, axis: Axis) -> LineCrossingFields.Direction {
    switch axis {
    case .horizontal: offset > 0 ? .right : .left
    case .vertical: offset > 0 ? .up : .down
    }
  }

  /// Right means each y goes with more x; up means each x goes with more y, as core moves them.
  public static func moved(_ line: Line, by offset: Double, axis: Axis) -> Line {
    guard offset != 0 else {
      return line
    }

    switch axis {
    case .vertical:
      return Line(intercept: line.intercept + offset, slope: line.slope)
    case .horizontal:
      return Line(intercept: line.intercept - line.slope * offset, slope: line.slope)
    }
  }

  /// Where two lines cross; the origin when they never do (validation keeps them crossing).
  public static func crossing(_ first: Line, _ second: Line) -> Point {
    guard !ChartsMath.isClose(first.slope, second.slope) else {
      return Point(x: 0, y: 0)
    }

    let x = (second.intercept - first.intercept) / (first.slope - second.slope)
    return Point(x: x, y: first.y(at: x))
  }

  public static func line(_ field: LineCrossingFields.Line) -> Line {
    Line(intercept: field.intercept, slope: field.slope)
  }

  /// How far a line can be dragged: twice the real shift each way, in quarter steps of it.
  public static func range(_ amount: Double) -> (min: Double, max: Double, step: Double) {
    (-amount * 2, amount * 2, amount / 4)
  }

  /// The chart's span, as main's `chartDomain`: from the origin to past every crossing the learner
  /// can reach, reaching below zero only as far as it takes for the resting and the right crossings
  /// to sit inside the handles' margin, with room to spare.
  public struct Domain: Hashable, Sendable {
    public let min: Point
    public let max: Point

    public var size: Point { Point(x: max.x - min.x, y: max.y - min.y) }
  }

  private static let headroom = 1.25
  private static let keptMargin = 0.16

  public static func domain(_ fields: LineCrossingFields) -> Domain {
    let axis = axis(of: fields.shift.direction)
    let reach = range(fields.shift.amount).max
    let lines = fields.lines.map(line)

    guard lines.count == 2 else {
      return Domain(min: Point(x: 0, y: 0), max: Point(x: 1, y: 1))
    }

    let reachable = [-reach, 0, reach].flatMap { offset in
      [
        crossing(moved(lines[0], by: offset, axis: axis), lines[1]),
        crossing(lines[0], moved(lines[1], by: offset, axis: axis)),
      ]
    }
    let kept = [crossing(lines[0], lines[1]), realCrossing(fields)]
    let upper = Point(
      x: (reachable.map(\.x).max() ?? 1) * headroom,
      y: ((reachable.map(\.y) + lines.map(\.intercept)).max() ?? 1) * headroom)
    let lowerBound = { (lowest: Double, upper: Double) in
      Swift.min(0, (lowest - keptMargin * upper) / (1 - keptMargin))
    }

    return Domain(
      min: Point(
        x: lowerBound(kept.map(\.x).min() ?? 0, upper.x),
        y: lowerBound(kept.map(\.y).min() ?? 0, upper.y)),
      max: upper)
  }

  private static func realCrossing(_ fields: LineCrossingFields) -> Point {
    let shifted = zip(fields.lines, realOffsets(fields)).map { field, amount in
      moved(line(field), by: amount, axis: fields.axis)
    }
    return crossing(shifted[0], shifted[1])
  }

  private static func realOffsets(_ fields: LineCrossingFields) -> [Double] {
    fields.lines.map { $0.id == fields.shift.line ? fields.realOffset : 0 }
  }

  private static func spanInside(_ line: Line, low: Point, high: Point) -> (
    from: Double, to: Double
  )? {
    guard line.slope != 0 else {
      return line.intercept >= low.y && line.intercept <= high.y ? (low.x, high.x) : nil
    }

    let atLow = (low.y - line.intercept) / line.slope
    let atHigh = (high.y - line.intercept) / line.slope
    let from = Swift.max(low.x, Swift.min(atLow, atHigh))
    let to = Swift.min(high.x, Swift.max(atLow, atHigh))
    return from <= to ? (from, to) : nil
  }

  public static func segment(_ line: Line, domain: Domain) -> (from: Point, to: Point) {
    let span = spanInside(line, low: domain.min, high: domain.max) ?? (0, 0)
    return (
      Point(x: span.from, y: line.y(at: span.from)), Point(x: span.to, y: line.y(at: span.to))
    )
  }

  public struct Slide: Sendable {
    public let offsets: [Double]
    let home: Double
    let axis: Axis
    let line: Line
    let low: Point
    let high: Point

    public func at(_ offset: Double) -> Point {
      let shifted = LineCrossingModel.moved(line, by: offset, axis: axis)
      let preferred = axis == .horizontal ? home + offset : home
      let span = LineCrossingModel.spanInside(shifted, low: low, high: high)
      let x = span.map { ChartsMath.clamp(preferred, $0.from, $0.to) } ?? preferred
      return Point(
        x: ChartsMath.clamp(x, low.x, high.x),
        y: ChartsMath.clamp(shifted.y(at: x), low.y, high.y))
    }

    public func nearest(to distance: (Point) -> Double) -> Double? {
      offsets.min { distance(at($0)) < distance(at($1)) }
    }
  }

  private struct HandleOption {
    let slide: Slide
    let rest: Point
    let stops: [Point]
    let crossings: [Point]
  }

  public static let handleReach = ceil(14 + 2.5 / 2)
  private static let handleShare = 0.82
  private static let crossingGap = 0.135
  private static let handlesApart = 0.2
  private static let handleShares = (0...20).map { Double($0) / 20 }.enumerated()
    .sorted {
      let (first, second) = (abs($0.element - handleShare), abs($1.element - handleShare))
      return first == second ? $0.offset < $1.offset : first < second
    }
    .map(\.element)

  private static func handleOptions(
    _ fields: LineCrossingFields, index: Int, rest: Point, plot: Point, domain: Domain
  ) -> [HandleOption] {
    let axis = axis(of: fields.shift.direction)
    let line = line(fields.lines[index])
    let other = self.line(fields.lines[1 - index])
    let size = domain.size
    let margin = Point(x: size.x * handleReach / plot.x, y: size.y * handleReach / plot.y)
    let low = Point(x: domain.min.x + margin.x, y: domain.min.y + margin.y)
    let high = Point(x: domain.max.x - margin.x, y: domain.max.y - margin.y)
    let full = range(fields.shift.amount)
    let count = Int(ChartsMath.jsRound((full.max - full.min) / full.step)) + 1
    let offsets = (0..<count).map {
      ChartsMath.snap(
        full.min + Double($0) * full.step, min: full.min, max: full.max, step: full.step)
    }
    .filter { spanInside(moved(line, by: $0, axis: axis), low: low, high: high) != nil }
    let visible = spanInside(line, low: domain.min, high: domain.max) ?? (0, 0)
    let resting = spanInside(line, low: low, high: high) ?? visible
    let crossings = offsets.map { crossing(moved(line, by: $0, axis: axis), other) }

    let along = { (share: Double) in
      ChartsMath.clamp(
        visible.from + (visible.to - visible.from) * share, resting.from, resting.to)
    }
    let isClear = { (x: Double) in
      hypot((x - rest.x) / size.x, (line.y(at: x) - rest.y) / size.y) >= crossingGap
    }
    let option = { (home: Double) in
      let slide = Slide(offsets: offsets, home: home, axis: axis, line: line, low: low, high: high)
      return HandleOption(
        slide: slide, rest: slide.at(0), stops: offsets.map(slide.at), crossings: crossings)
    }

    let shares = handleShares.filter { isClear(along($0)) }
    return (shares.isEmpty ? [handleShare] : shares).map { option(along($0)) }
  }

  private static func isOnTheWay(_ offset: Double, _ real: Double) -> Bool {
    offset >= Swift.min(0, real) && offset <= Swift.max(0, real)
  }

  /// Main's `pairCost`, compared in order: on the screens that stay, at rest and at the real
  /// answer, how far a handle runs onto the other or under the crossing; the stops on the way to
  /// the answer where the moving handle lands on the other's rest; the same at the other stops; the
  /// stops where the crossing, sliding along the other line, passes over a resting handle.
  private static func pairCost(
    _ first: HandleOption, _ second: HandleOption, real: [Double], realCrossing: Point,
    domain: Domain
  ) -> [Double] {
    let size = domain.size
    let distance = { (point: Point, to: Point) in
      hypot((point.x - to.x) / size.x, (point.y - to.y) / size.y)
    }
    let near = { (points: [Point], to: Point, gap: Double) in
      Double(points.count { distance($0, to) < gap })
    }
    let overlap = { (point: Point, to: Point, gap: Double) in
      Swift.max(0, gap - distance(point, to))
    }
    let firstAtReal = first.slide.at(real[0])
    let secondAtReal = second.slide.at(real[1])
    let stops = { (option: HandleOption, real: Double, onTheWay: Bool) in
      zip(option.stops, option.slide.offsets).filter { isOnTheWay($0.1, real) == onTheWay }
        .map(\.0)
    }
    let handlesMet = { (onTheWay: Bool) in
      near(stops(first, real[0], onTheWay), second.rest, handlesApart)
        + near(stops(second, real[1], onTheWay), first.rest, handlesApart)
    }

    return [
      overlap(first.rest, second.rest, handlesApart)
        + overlap(firstAtReal, secondAtReal, handlesApart)
        + overlap(firstAtReal, realCrossing, crossingGap)
        + overlap(secondAtReal, realCrossing, crossingGap),
      handlesMet(true),
      handlesMet(false),
      near(first.crossings, second.rest, crossingGap)
        + near(second.crossings, first.rest, crossingGap),
    ]
  }

  public static func slides(_ fields: LineCrossingFields, plot: Point) -> [Slide] {
    guard fields.lines.count == 2, plot.x > 0, plot.y > 0 else {
      return []
    }

    let domain = domain(fields)
    let axis = axis(of: fields.shift.direction)
    let lines = fields.lines.map(line)
    let rest = crossing(lines[0], lines[1])
    let real = realOffsets(fields)
    let realCrossing = crossing(
      moved(lines[0], by: real[0], axis: axis), moved(lines[1], by: real[1], axis: axis))
    let firsts = handleOptions(fields, index: 0, rest: rest, plot: plot, domain: domain)
    let seconds = handleOptions(fields, index: 1, rest: rest, plot: plot, domain: domain)

    var best: (cost: [Double], pair: [Slide])?
    for first in firsts {
      for second in seconds {
        let cost = pairCost(
          first, second, real: real, realCrossing: realCrossing, domain: domain)
        if best.map({ cost.lexicographicallyPrecedes($0.cost) }) ?? true {
          best = (cost, [first.slide, second.slide])
        }
      }
    }

    return best?.pair ?? []
  }

  public enum Change {
    case up, down, same
  }

  public static func change(_ before: Double, _ after: Double) -> Change {
    let slack = max(abs(before), 1) * 1e-9

    if abs(after - before) <= slack {
      return .same
    }

    return after > before ? .up : .down
  }

  /// Core's grading of the interaction: the right line moved the right way.
  public static func grade(_ fields: LineCrossingFields, _ answer: ActivityAnswer) -> Bool {
    guard let shift = try? answer.decode(as: LineShiftAnswer.self) else {
      return false
    }

    return shift.kind == "curveShift" && shift.curve == fields.shift.line
      && shift.direction == fields.shift.direction
  }
}
