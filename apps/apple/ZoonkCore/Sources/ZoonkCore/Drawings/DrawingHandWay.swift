import CoreGraphics

/// Where the hand that shows a move starts, and the two places it goes through before it's back.
public struct DrawingHandWay: Equatable, Sendable {
  /// Far enough to read as a drag, and too short to say where to stop.
  private static let mostDrag = 26.0

  public let first, second, last: CGPoint
  /// Several things to tap: standing still over one of them would point at an answer.
  public let isChoice: Bool

  /// From where it stands through two other places of a tool.
  public init(from first: CGPoint, through second: CGPoint, to last: CGPoint, isChoice: Bool) {
    self.first = first
    self.second = second
    self.last = last
    self.isChoice = isChoice
  }

  /// A drag both ways from where it stands, where it can go both ways, so neither is the answer.
  /// `handle` is where the hand holds it, which a knob puts away from its middle.
  public init(dragging handle: CGPoint, at place: Double, on track: DrawingTrack) {
    let stop = Int(place.rounded())
    let here = track.stops.indices.contains(stop) ? track.stops[stop] : handle

    func towards(_ next: Int) -> CGPoint {
      guard track.stops.indices.contains(next) else { return handle }
      let (x, y) = (track.stops[next].x - here.x, track.stops[next].y - here.y)
      let distance = hypot(x, y)
      let part = distance == 0 ? 0 : min(1, Self.mostDrag / distance)
      return CGPoint(x: handle.x + x * part, y: handle.y + y * part)
    }

    first = handle
    second = towards(stop + 1)
    last = towards(stop - 1)
    isChoice = false
  }

  /// Over the first, the middle and the last thing to tap, so none stands out as the answer.
  public init?(over spots: [CGPoint]) {
    guard let first = spots.first, let last = spots.last else { return nil }
    self.first = first
    second = spots[spots.count / 2]
    self.last = last
    isChoice = spots.count > 1
  }
}
