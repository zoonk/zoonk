import CoreGraphics

/// The way a dragged thing goes, from stop to stop. A place on it is a number such as 2.4, between
/// the third stop and the fourth.
public struct DrawingTrack: Equatable, Sendable {
  /// A way shorter than this takes this much of a finger, so every stop can be felt.
  private static let leastReach = 96.0

  public let stops: [CGPoint]

  public init(stops: [CGPoint]) {
    self.stops = stops
  }

  public func point(at place: Double) -> CGPoint {
    guard stops.count > 1 else { return stops.first ?? .zero }
    let index = min(stops.count - 2, max(0, Int(place)))
    let (a, b, part) = (stops[index], stops[index + 1], place - Double(index))
    return CGPoint(x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part)
  }

  public func place(nearest point: CGPoint) -> Double {
    var best = (place: 0.0, distance: Double.infinity)

    for (index, (a, b)) in zip(stops, stops.dropFirst()).enumerated() {
      let along = CGVector(dx: b.x - a.x, dy: b.y - a.y)
      let length = along.dx * along.dx + along.dy * along.dy
      let part =
        length == 0
        ? 0 : min(1, max(0, ((point.x - a.x) * along.dx + (point.y - a.y) * along.dy) / length))
      let distance = hypot(point.x - a.x - along.dx * part, point.y - a.y - along.dy * part)

      if distance < best.distance { best = (Double(index) + part, distance) }
    }

    return best.place
  }

  /// Where a finger that moved by `offset` took what was at `place`.
  public func place(from place: Double, movedBy offset: CGSize) -> Double {
    guard let first = stops.first, let last = stops.last else { return 0 }
    let length = hypot(last.x - first.x, last.y - first.y)
    let share = length > 1 ? length / max(length, Self.leastReach) : 1
    let start = point(at: place)
    return self.place(
      nearest: CGPoint(x: start.x + offset.width * share, y: start.y + offset.height * share))
  }

  /// The way to the stop before and to the one after, in radians, so on a curve they follow it.
  public func directions(at place: Double) -> (back: Double?, on: Double?) {
    let here = point(at: place)
    let angle = { (index: Int) in
      Double(atan2(self.stops[index].y - here.y, self.stops[index].x - here.x))
    }

    return (
      back: place > 0.05 ? angle(max(0, Int((place - 0.05).rounded(.up)) - 1)) : nil,
      on: place < Double(stops.count) - 1.05
        ? angle(min(stops.count - 1, Int(place + 0.05) + 1)) : nil
    )
  }
}
