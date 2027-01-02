import SwiftUI

extension InstrumentPen {
  /// Lips skip the seventh, which no instrument plays in tune.
  private static let rungs = [8, 6, 5, 4, 3, 2]

  /// How high the lips buzz: the same valves or slide give another note one rung up.
  func lipLadder(partial: Int, y: Double, isLit: Bool) {
    for (index, rung) in Self.rungs.enumerated() {
      let isPlayed = rung == partial
      let width = isPlayed ? 46.0 : 22
      let step = CGRect(
        x: InstrumentDrawing.width - 23 - width / 2, y: y + Double(index) * 30, width: width,
        height: 10)
      if isPlayed, isLit { light(around: step, room: 10) }
      context.fill(
        Path(roundedRect: step, cornerRadius: 5),
        with: .color(isPlayed ? Self.ink(isLit: isLit) : Self.ink.opacity(0.15)))
    }
  }
}

struct ValvesDrawing: View {
  let valves: Int
  let pressed: [Int]
  let partial: Int
  let isLit: Bool

  var body: some View {
    InstrumentDrawing(height: 204, isLit: isLit) { pen in
      let gap = (InstrumentDrawing.width - 60) / Double(valves)
      let places = (1...max(valves, 1)).map { (valve: $0, x: (Double($0) - 0.5) * gap) }

      for (valve, x) in places { drawBody(valve, x: x, pen) }
      if isLit {
        for (valve, x) in places where pressed.contains(valve) {
          pen.light(around: CGRect(x: x - 38, y: top(valve), width: 76, height: 44))
        }
      }
      for (valve, x) in places { drawCap(valve, x: x, pen) }

      pen.lipLadder(partial: partial, y: 22, isLit: isLit)
    }
  }

  private func top(_ valve: Int) -> Double { pressed.contains(valve) ? 52 : 4 }

  private func drawBody(_ valve: Int, x: Double, _ pen: InstrumentPen) {
    let faint = InstrumentPen.ink.opacity(0.25)

    pen.context.stroke(
      Path(roundedRect: CGRect(x: x - 30, y: 96, width: 60, height: 104), cornerRadius: 10),
      with: .color(faint), lineWidth: 3)

    if !pressed.contains(valve) {
      pen.line(
        from: CGPoint(x: x, y: top(valve) + 44), to: CGPoint(x: x, y: 96), width: 8, color: faint)
    }
  }

  private func drawCap(_ valve: Int, x: Double, _ pen: InstrumentPen) {
    let isDown = pressed.contains(valve)
    let top = top(valve)
    let cap = Path(
      roundedRect: CGRect(x: x - 38, y: top + 1.5, width: 76, height: 41), cornerRadius: 12)

    if isDown {
      pen.context.fill(cap, with: .color(InstrumentPen.ink(isLit: isLit)))
    } else {
      pen.context.stroke(cap, with: .color(InstrumentPen.ink.opacity(0.4)), lineWidth: 3)
    }

    pen.text(
      String(valve), at: CGPoint(x: x, y: top + 22), size: 24, weight: .semibold,
      color: isDown ? InstrumentPen.paper(isLit: isLit) : .mutedForeground)
  }
}

struct SlideDrawing: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let positions: Int
  let position: Int
  let partial: Int
  let isLit: Bool

  var body: some View {
    SlideCanvas(
      positions: positions, position: position, partial: partial, isLit: isLit,
      reach: Double(position)
    )
    .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: position)
  }
}

private struct SlideCanvas: View, @MainActor Animatable {
  private static let top = 48.0
  private static let bottom = 116.0

  let positions: Int
  let position: Int
  let partial: Int
  let isLit: Bool
  /// Where the slide is on its way to `position`.
  var reach: Double

  var animatableData: Double {
    get { reach }
    set { reach = newValue }
  }

  private func x(_ place: Double) -> Double {
    98 + (place - 1) / Double(max(positions - 1, 1)) * (276 - 98)
  }

  var body: some View {
    InstrumentDrawing(height: 200, isLit: isLit) { pen in
      for y in [Self.top, Self.bottom] {
        pen.line(
          from: CGPoint(x: 0, y: y), to: CGPoint(x: 50, y: y), width: 16,
          color: InstrumentPen.ink.opacity(0.25))
      }

      let bend = (Self.bottom - Self.top) / 2
      let turn = x(reach) - bend
      var slide = Path()
      slide.move(to: CGPoint(x: 20, y: Self.top))
      slide.addLine(to: CGPoint(x: turn, y: Self.top))
      slide.addArc(
        center: CGPoint(x: turn, y: Self.top + bend), radius: bend, startAngle: .degrees(-90),
        endAngle: .degrees(90), clockwise: false)
      slide.addLine(to: CGPoint(x: 20, y: Self.bottom))
      pen.context.stroke(
        slide, with: .color(InstrumentPen.ink), style: StrokeStyle(lineWidth: 8, lineCap: .round))

      // Less room than elsewhere: the next place is close.
      if isLit { pen.light(at: CGPoint(x: x(Double(position)), y: 172), room: 9) }

      for place in 1...max(positions, 1) {
        let point = CGPoint(x: x(Double(place)), y: 172)

        if place == position {
          pen.finger(
            place, at: point, ink: InstrumentPen.ink(isLit: isLit),
            paper: InstrumentPen.paper(isLit: isLit))
        } else {
          pen.text(String(place), at: point, size: 16, color: .mutedForeground)
        }
      }

      pen.lipLadder(partial: partial, y: 16, isLit: isLit)
    }
  }
}

/// Drawn as it's held, mouthpiece up.
struct HolesDrawing: View {
  private static let unit = 40.0
  private static let room = 0.8
  private static let tube = 0.72
  private static let radius = 0.42 * unit

  let holes: [PlayDrawing.Hole]
  let closed: [String]
  let isLit: Bool

  var body: some View {
    let side = max(holes.map { abs($0.x) }.max() ?? 0, Self.tube) + Self.room
    let top = (holes.map(\.y).min() ?? 0) - Self.room
    let height = ((holes.map(\.y).max() ?? 0) + Self.room - top) * Self.unit

    InstrumentDrawing(width: side * 2 * Self.unit, height: height, isLit: isLit) { pen in
      let tube = CGRect(
        x: (side - Self.tube) * Self.unit, y: 0, width: Self.tube * 2 * Self.unit, height: height)
      pen.context.fill(
        Path(roundedRect: tube, cornerRadius: Self.tube * Self.unit),
        with: .color(InstrumentPen.ink.opacity(0.05)))

      let center = { (hole: PlayDrawing.Hole) in
        CGPoint(x: (hole.x + side) * Self.unit, y: (hole.y - top) * Self.unit)
      }

      // A note with no finger down lights up the instrument itself.
      if isLit, closed.isEmpty {
        pen.light(Path(roundedRect: tube, cornerRadius: Self.tube * Self.unit))
      } else if isLit {
        for hole in holes where closed.contains(hole.id) {
          pen.light(at: center(hole), radius: Self.radius)
        }
      }

      // Half a hole goes over the whole one it belongs to.
      for hole in holes.filter({ $0.shape != .half }) + holes.filter({ $0.shape == .half }) {
        draw(hole, at: center(hole), &pen)
      }
    }
  }

  /// An open hole in the dark would look closed there: one under a half that's down, and every one
  /// on a tube lit whole.
  private func liesOnLight(_ hole: PlayDrawing.Hole) -> Bool {
    closed.isEmpty
      ? abs(hole.x) < Self.tube
      : holes.contains { closed.contains($0.id) && $0.x == hole.x && $0.y == hole.y }
  }

  private func draw(_ hole: PlayDrawing.Hole, at center: CGPoint, _ pen: inout InstrumentPen) {
    let isClosed = closed.contains(hole.id)
    let isOnLight = isLit && (isClosed || liesOnLight(hole))
    let shape: Path

    switch hole.shape {
    case .hole:
      shape = pen.circle(center, radius: Self.radius)
    case .key:
      shape = Path(
        roundedRect: CGRect(
          x: center.x - 0.43 * Self.unit, y: center.y - 0.26 * Self.unit, width: 0.86 * Self.unit,
          height: 0.52 * Self.unit),
        cornerRadius: 0.26 * Self.unit)
    case .half:
      guard isClosed else { return }
      shape = Path { path in
        path.addArc(
          center: center, radius: Self.radius, startAngle: .zero, endAngle: .degrees(180),
          clockwise: false)
        path.closeSubpath()
      }
    }

    let ink = InstrumentPen.ink(isLit: isOnLight).opacity(isClosed ? 1 : 0.35)
    pen.context.fill(
      shape, with: .color(isClosed ? ink : InstrumentPen.paper(isLit: isOnLight)))
    pen.context.stroke(shape, with: .color(ink), lineWidth: 3)
  }
}
