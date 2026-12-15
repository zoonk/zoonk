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
  public struct Line: Hashable {
    public var intercept: Double
    public var slope: Double

    public init(intercept: Double, slope: Double) {
      self.intercept = intercept
      self.slope = slope
    }

    public func y(at x: Double) -> Double { intercept + slope * x }
  }

  public struct Point: Hashable {
    public let x: Double
    public let y: Double

    public init(x: Double, y: Double) {
      self.x = x
      self.y = y
    }
  }

  public enum Axis {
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

  /// A saved answer keeps only which line moved and which way, so its line goes back as far as the
  /// real move.
  public static func restoredOffsets(
    _ fields: LineCrossingFields, answer: ActivityAnswer?
  ) -> [String: Double] {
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

  public static func domain(_ fields: LineCrossingFields) -> Point {
    let axis = axis(of: fields.shift.direction)
    let reach = range(fields.shift.amount).max
    let lines = fields.lines.map(line)

    guard lines.count == 2 else {
      return Point(x: 1, y: 1)
    }

    let points = [-reach, 0, reach].flatMap { offset in
      [
        crossing(moved(lines[0], by: offset, axis: axis), lines[1]),
        crossing(lines[0], moved(lines[1], by: offset, axis: axis)),
      ]
    }

    let x = max(points.map(\.x).max() ?? 1, 1)
    let y = max(points.map(\.y).max() ?? 1, lines.map(\.intercept).max() ?? 1, 1)

    return Point(x: x * 1.25, y: y * 1.25)
  }

  public static func segment(_ line: Line, domain: Point) -> (from: Point, to: Point) {
    guard line.slope != 0 else {
      return (Point(x: 0, y: line.intercept), Point(x: domain.x, y: line.intercept))
    }

    let atBottom = -line.intercept / line.slope
    let atTop = (domain.y - line.intercept) / line.slope
    let from = max(0, min(atBottom, atTop))
    let to = min(domain.x, max(atBottom, atTop))
    let (start, end) = from <= to ? (from, to) : (0, 0)

    return (Point(x: start, y: line.y(at: start)), Point(x: end, y: line.y(at: end)))
  }

  public static func handlePoint(
    _ line: Line, domain: Point, share: Double, plot: Point, radius: Double,
    preferredX: Double? = nil
  )
    -> Point
  {
    let inset = ceil(radius)
    let low = Point(x: domain.x * inset / plot.x, y: domain.y * inset / plot.y)
    let high = Point(x: domain.x - low.x, y: domain.y - low.y)
    let visible = segment(line, domain: domain)
    let preferred = preferredX ?? (visible.from.x + (visible.to.x - visible.from.x) * share)
    var x = min(max(preferred, low.x), high.x)
    if line.slope != 0 {
      let first = (low.y - line.intercept) / line.slope
      let second = (high.y - line.intercept) / line.slope
      let from = max(low.x, min(first, second))
      let to = min(high.x, max(first, second))
      if from <= to { x = min(max(preferred, from), to) }
    }
    return Point(x: x, y: min(max(line.y(at: x), low.y), high.y))
  }

  private struct Option {
    let rest: Point
    let answer: Point
    let onWay: [Point]
    let otherStops: [Point]
    let crossings: [Point]
  }

  /// As on web, choose the pair together so moving one line doesn't cover the other handle.
  public static func handles(
    _ fields: LineCrossingFields, offsets: [String: Double], plot: Point, radius: Double
  ) -> [Point] {
    let domain = domain(fields)
    let axis = axis(of: fields.shift.direction)
    let lines = fields.lines.map(line)
    guard lines.count == 2 else { return [] }
    let real = fields.lines.map { $0.id == fields.shift.line ? fields.realOffset : 0 }
    let rest = crossing(lines[0], lines[1])
    let answer = crossing(
      moved(lines[0], by: real[0], axis: axis), moved(lines[1], by: real[1], axis: axis))
    let shares = (0...20).map { Double($0) / 20 }.sorted { abs($0 - 0.82) < abs($1 - 0.82) }
    func distance(_ a: Point, _ b: Point) -> Double {
      hypot((a.x - b.x) / domain.x, (a.y - b.y) / domain.y)
    }
    func position(_ index: Int, _ home: Point, _ offset: Double) -> Point {
      let shifted = moved(lines[index], by: offset, axis: axis)
      return handlePoint(
        shifted, domain: domain, share: 0, plot: plot, radius: radius,
        preferredX: home.x + (axis == .horizontal ? offset : 0))
    }
    func options(_ index: Int) -> [Option] {
      let range = range(fields.shift.amount)
      let offsets = (-8...8).map { Double($0) * range.step }.filter { amount in
        let shifted = moved(lines[index], by: amount, axis: axis)
        let p = handlePoint(shifted, domain: domain, share: 0.5, plot: plot, radius: radius)
        return abs(shifted.y(at: p.x) - p.y) < 1e-8
      }
      let crossings = offsets.map {
        crossing(moved(lines[index], by: $0, axis: axis), lines[1 - index])
      }
      let homes = shares.map {
        handlePoint(lines[index], domain: domain, share: $0, plot: plot, radius: radius)
      }
      let clear = homes.filter { distance($0, rest) >= 0.135 }
      let path = min(0, real[index])...max(0, real[index])
      let onWay = offsets.filter { path.contains($0) }
      let other = offsets.filter { !path.contains($0) }
      return (clear.isEmpty ? Array(homes.prefix(1)) : clear).map { home in
        Option(
          rest: home, answer: position(index, home, real[index]),
          onWay: onWay.map { position(index, home, $0) },
          otherStops: other.map { position(index, home, $0) }, crossings: crossings)
      }
    }
    func cost(_ a: Option, _ b: Option) -> [Double] {
      func near(_ points: [Point], _ point: Point, _ gap: Double) -> Double {
        Double(points.count { distance($0, point) < gap })
      }
      let overlap =
        max(0, 0.2 - distance(a.rest, b.rest)) + max(0, 0.2 - distance(a.answer, b.answer))
      let covered =
        max(0, 0.135 - distance(a.answer, answer)) + max(0, 0.135 - distance(b.answer, answer))
      return [
        overlap + covered,
        near(a.onWay, b.rest, 0.2) + near(b.onWay, a.rest, 0.2),
        near(a.otherStops, b.rest, 0.2) + near(b.otherStops, a.rest, 0.2),
        near(a.crossings, b.rest, 0.135) + near(b.crossings, a.rest, 0.135),
      ]
    }
    let seconds = options(1)
    var best = [Double.infinity]
    var homes: [Point] = []
    for first in options(0) {
      for second in seconds {
        let score = cost(first, second)
        if score.lexicographicallyPrecedes(best) {
          best = score
          homes = [first.rest, second.rest]
        }
      }
    }
    return homes.enumerated().map { index, home in
      position(index, home, offsets[fields.lines[index].id] ?? 0)
    }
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
