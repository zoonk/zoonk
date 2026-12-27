import SwiftUI

/// A picture of the lesson's drawing. It keeps its own type size and scales as a whole, so its words
/// stay where the drawing needs them.
struct DrawingView: View {
  /// Main's `max-w-90`.
  static let maximumWidth: CGFloat = 360

  let stage: DrawingStage
  let place: Int
  let marks: Set<String>
  /// The part the screen is about. The rest is faded, so the same drawing shows something else on
  /// each one.
  let look: DrawingArea?
  /// What the screen says of it, for VoiceOver while the drawing's own words would tell too much.
  let name: String

  var body: some View {
    let shapes = stage.book.plain(stage.book.start(of: place).shapes)

    DrawingCanvas(
      stage: stage, shapes: { _ in shapes }, marks: marks, look: look, hints: nil, isMoving: false
    )
    .drawingLabel(stage.book.label(of: place, hasRun: false) ?? name)
    .drawingFrame(stage.book)
  }
}

/// The drawing a finger moves, or that the button plays.
struct PlayedDrawing: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.accessibilityVoiceOverEnabled) private var isVoiceOverOn
  @State private var hintsStart: Date?

  let stage: DrawingStage
  let player: DrawnPlayer
  let name: String
  let soundsEnabled: Bool

  var body: some View {
    let hints = player.hasRun ? nil : DrawingHints(player)
    let nods = hints?.nods.isEmpty == false

    ZStack(alignment: .topLeading) {
      DrawingCanvas(
        stage: stage, shapes: player.shown, marks: player.marks, hints: hints,
        hintsStart: hintsStart, isMoving: player.isMoving || hintsStart != nil
      )
      .drawingLabel(player.label ?? name)

      DrawingTouches(stage: stage, player: player, soundsEnabled: soundsEnabled)

      if let way = hints?.hand { DrawingHand(way: way, book: stage.book) }
    }
    .drawingFrame(stage.book)
    .task(id: HintKey(isShown: hints != nil, nods: nods)) {
      hintsStart = nil
      guard hints != nil, !reduceMotion else { return }

      repeat {
        guard (try? await Task.sleep(for: .seconds(DrawingHints.wait))) != nil else { return }
        hintsStart = .now
        guard (try? await Task.sleep(for: .seconds(DrawingHints.length))) != nil else { return }
        hintsStart = nil
        guard (try? await Task.sleep(for: .seconds(DrawingHints.pause))) != nil else { return }
      } while nods
    }
  }

  private struct HintKey: Equatable {
    let isShown: Bool
    let nods: Bool
  }
}

extension View {
  fileprivate func drawingLabel(_ label: String) -> some View {
    accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: label))
      .accessibilityAddTraits(.isImage)
  }

  fileprivate func drawingFrame(_ book: DrawingBook) -> some View {
    aspectRatio(book.size, contentMode: .fit)
      .frame(maxWidth: DrawingView.maximumWidth)
      .frame(maxWidth: .infinity)
  }
}

private struct DrawingCanvas: View {
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.colorSchemeContrast) private var contrast

  let stage: DrawingStage
  let shapes: @MainActor (Date) -> [PaintedShape]
  let marks: Set<String>
  var look: DrawingArea?
  let hints: DrawingHints?
  var hintsStart: Date?
  let isMoving: Bool

  var body: some View {
    let painter = DrawingPainter(stage: stage, isNight: colorScheme == .dark)
    let size = stage.book.size
    let highlight = Color.warning.opacity(contrast == .increased ? 0.4 : 0.22)

    TimelineView(.animation(paused: !isMoving)) { timeline in
      let shapes = shapes(timeline.date)
      let icons = stage.icons.count
      let elapsed = hintsStart.map { timeline.date.timeIntervalSince($0) }

      Canvas { context, canvas in
        // Read here so an icon that arrives draws.
        _ = icons
        context.scaleBy(x: canvas.width / size.width, y: canvas.height / size.height)

        for shape in shapes where marks.contains(shape.id) {
          let mark = CGRect(
            x: shape.frame.minX - 4, y: shape.frame.minY - shape.size * 1.06,
            width: shape.frame.width + 8, height: shape.size * 1.4)
          context.fill(Path(roundedRect: mark, cornerRadius: 4), with: .color(highlight))
        }

        if let hints {
          hints.draw(shapes, with: painter, at: elapsed, in: context)
        } else {
          painter.paint(shapes, in: context)
        }

        if let look { fade(around: look, in: context) }
      }
    }
  }

  private func fade(around look: DrawingArea, in context: GraphicsContext) {
    var path = Path(CGRect(origin: .zero, size: stage.book.size))
    path.addRoundedRect(
      in: CGRect(x: look.x, y: look.y, width: look.width, height: look.height),
      cornerSize: CGSize(width: 14, height: 14), style: .circular)
    context.fill(
      path, with: .color(Color(.background).opacity(0.8)), style: FillStyle(eoFill: true))
  }
}

/// What can be touched says so: a ring that breathes twice as it appears, an arrow that nods the way
/// it can go, and where rings would crowd each other, the things themselves nod together.
@MainActor
struct DrawingHints {
  private struct Handle {
    let center: CGPoint
    let size: CGSize
    let back, on: Double?
    let isHeld: Bool
    let knob: Knob?

    /// Where a finger holds it.
    var grip: CGPoint {
      CGPoint(x: center.x + (knob?.offset.width ?? 0), y: center.y + (knob?.offset.height ?? 0))
    }
  }

  /// A round knob on a track, and the color that tells it from others.
  private struct Knob {
    let offset: CGSize
    let paint: DrawnPaint?
  }

  /// Lines around what's touched take the panel's color, so they stand off what's behind them.
  private static let panel = Color(.background).mix(with: .muted, by: 0.5)

  static let wait = 0.35
  static let length = 1.8
  /// What nods does it again when nobody has touched it for a while.
  static let pause = 4.85

  let nods: Set<String>
  /// What the hand does, until they do it themselves.
  let hand: DrawingHandWay?
  private let rings: [DrawingBook.Spot]
  private let handles: [Handle]

  init?(_ player: DrawnPlayer) {
    let moves = player.moves
    let taps = moves.filter { $0.kind == .tap }
    let resting = player.book.start(of: player.place).shapes
    let spots = taps.compactMap { player.spot(of: $0)?.frame }
    let isTight =
      spots.count > 2
      || spots.indices.contains { index in
        spots[(index + 1)...].contains {
          spots[index].insetBy(dx: -7, dy: -7).intersects($0.insetBy(dx: -7, dy: -7))
        }
      }

    nods = isTight ? Set(taps.map(\.id)) : []
    rings =
      isTight
      ? []
      : taps.compactMap { move in
        player.spot(of: move).map { Self.shaped($0, as: move.id, in: resting) }
      }
    handles = moves.compactMap { move in
      guard
        let track = player.held?.move.id == move.id
          ? player.held?.track
          : player.book.track(of: move)
      else { return nil }
      let isHeld = player.held?.move.id == move.id
      let at = isHeld ? player.held?.at ?? 0 : player.stop(of: move, on: track)
      let ways = track.directions(at: at)
      let frame = player.spot(of: move)?.frame

      return Handle(
        center: track.point(at: at), size: frame?.size ?? CGSize(width: 44, height: 44),
        back: ways.back, on: ways.on, isHeld: isHeld,
        knob: frame.flatMap { Self.knob(of: move.id, at: $0, in: resting) })
    }

    if player.hasTouched {
      hand = nil
    } else if let drag = moves.first(where: { $0.kind == .drag }), let handle = handles.first,
      let track = player.book.track(of: drag)
    {
      hand = DrawingHandWay(
        dragging: handle.grip, at: player.stop(of: drag, on: track), on: track)
    } else {
      hand = DrawingHandWay(over: spots.map { CGPoint(x: $0.midX, y: $0.midY) })
    }

    if moves.isEmpty { return nil }
  }

  /// The ring takes the shape of the box that's touched, also when the id is on what's around it.
  private static func shaped(
    _ spot: DrawingBook.Spot, as id: String, in shapes: [PaintedShape]
  ) -> DrawingBook.Spot {
    let box = shapes.first {
      $0.traits.kind == .box && $0.owner == id && abs($0.frame.width - spot.frame.width) < 4
        && abs($0.frame.height - spot.frame.height) < 4
    }
    guard let box, Set(box.corners).count == 1 else { return spot }
    return DrawingBook.Spot(frame: spot.frame, round: max(1, box.corners[0]))
  }

  private static func knob(of id: String, at spot: CGRect, in shapes: [PaintedShape]) -> Knob? {
    let mine = shapes.filter { $0.owner == id }
    guard !mine.contains(where: { $0.traits.kind == .image }),
      let knob = mine.first(where: {
        $0.traits.kind == .box && abs($0.frame.width - $0.frame.height) < 2
          && (14...34).contains($0.frame.width) && Set($0.corners).count == 1
          && $0.corners[0] >= $0.frame.width / 2 - 1
      })
    else { return nil }

    return Knob(
      offset: CGSize(
        width: knob.frame.midX - spot.midX, height: knob.frame.midY - spot.midY),
      paint: [knob.fill, knob.stroke].compactMap(\.self).first(where: \.isColorful))
  }

  func draw(
    _ shapes: [PaintedShape], with painter: DrawingPainter, at elapsed: Double?,
    in context: GraphicsContext
  ) {
    // A ring never hides a word: whatever is written where it passes is written over it.
    let crossed = { (shape: PaintedShape) in
      shape.traits.kind == .text
        && rings.contains {
          $0.frame.insetBy(dx: -14, dy: -14).intersects(
            CGRect(
              x: shape.frame.minX, y: shape.frame.minY - shape.size,
              width: shape.frame.width, height: shape.size * 1.3))
        }
    }
    var nodding = context
    nodding.translateBy(x: 0, y: Self.nod(at: elapsed))

    for shape in shapes where !crossed(shape) {
      painter.paint(shape, in: nods.contains(String(shape.owner)) ? nodding : context)
    }

    for ring in rings { draw(ring, at: elapsed, in: context) }
    for shape in shapes where crossed(shape) {
      painter.paint(shape, in: context, halo: Self.panel)
    }
    for handle in handles { draw(handle, with: painter, at: elapsed, in: context) }
  }

  private func draw(_ ring: DrawingBook.Spot, at elapsed: Double?, in context: GraphicsContext) {
    var context = context
    let breath = Self.beat(elapsed, seconds: 0.9)
    context.opacity = 1 - 0.55 * breath
    context.translateBy(x: ring.frame.midX, y: ring.frame.midY)
    context.scaleBy(x: 1 + 0.06 * breath, y: 1 + 0.06 * breath)
    context.translateBy(x: -ring.frame.midX, y: -ring.frame.midY)

    let (width, height) = (ring.frame.width, ring.frame.height)
    let isRound =
      abs(width - height) < 8 && width < 64 && (ring.round == 0 || ring.round >= width / 2 - 1)
    let out: CGFloat = 5
    let path: Path

    if isRound {
      let radius = max(width, height) / 2 + out
      path = Path(
        ellipseIn: CGRect(
          x: ring.frame.midX - radius, y: ring.frame.midY - radius, width: radius * 2,
          height: radius * 2))
    } else {
      path = Path(
        roundedRect: ring.frame.insetBy(dx: -out, dy: -out),
        cornerRadius: (ring.round == 0 ? 8 : ring.round) + out)
    }

    context.stroke(path, with: .color(Self.panel), lineWidth: 7)
    context.stroke(path, with: .color(.vizAccent), lineWidth: 3)
  }

  private func draw(
    _ handle: Handle, with painter: DrawingPainter, at elapsed: Double?,
    in context: GraphicsContext
  ) {
    var context = context
    context.translateBy(x: handle.grip.x, y: handle.grip.y)
    let ways = [(handle.back, false), (handle.on, true)].compactMap { way, isOn in
      way.map { (turn: $0, isOn: isOn) }
    }
    let reach = { (turn: Double) in
      (abs(cos(turn)) * handle.size.width + abs(sin(turn)) * handle.size.height) / 2
    }
    let nudge = 5 * Self.beat(elapsed.map { $0 - 0.05 }, seconds: 0.7)

    // A knob, or something thin, is a handle to hold, with its arrows on it. Anything else has them
    // at its sides.
    let isHandle = handle.knob != nil || ways.first.map { reach($0.turn) < 10 } == true

    if isHandle {
      let radius = (handle.isHeld ? 2.0 : 0) + (handle.knob == nil ? 15 : 14)
      let disc = Path(
        ellipseIn: CGRect(x: -radius, y: -radius, width: radius * 2, height: radius * 2))
      context.fill(
        disc, with: .color(handle.knob?.paint.map(painter.color) ?? .vizAccent))
      context.stroke(disc, with: .color(Self.panel), lineWidth: 3)
    } else if handle.isHeld {
      context.opacity *= 0.6
    }

    for way in ways {
      var arrow = context
      arrow.rotate(by: .radians(way.turn))
      if way.isOn { arrow.translateBy(x: nudge, y: 0) }

      if isHandle {
        arrow.fill(
          Self.arrow(from: 3.5, to: 10.5, half: 5.5), with: .color(Color(.systemBackground)))
      } else {
        let far = reach(way.turn)
        let path = Self.arrow(from: far + 4, to: far + 15, half: 9)
        arrow.stroke(
          path, with: .color(Self.panel),
          style: StrokeStyle(lineWidth: 3, lineJoin: .round))
        arrow.fill(path, with: .color(.vizAccent))
      }
    }
  }

  private static func arrow(from start: CGFloat, to end: CGFloat, half: CGFloat) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: start, y: -half))
    path.addLine(to: CGPoint(x: end, y: 0))
    path.addLine(to: CGPoint(x: start, y: half))
    path.closeSubpath()
    return path
  }

  /// Up and back twice, from 0 to 1.
  private static func beat(_ elapsed: Double?, seconds: Double) -> Double {
    guard let elapsed, (0..<seconds * 2).contains(elapsed) else { return 0 }
    return (1 - cos(2 * .pi * elapsed / seconds)) / 2
  }

  /// A hop up, a little past, and back.
  private static func nod(at elapsed: Double?) -> Double {
    guard let elapsed, elapsed < 0.98 else { return 0 }
    let ease = { (t: Double) in (1 - cos(.pi * t)) / 2 }

    return switch elapsed {
    case ..<0.28: -4 * ease(elapsed / 0.28)
    case ..<0.56: -4 + 5 * ease((elapsed - 0.28) / 0.28)
    default: 1 - ease((elapsed - 0.56) / 0.42)
    }
  }
}

extension DrawnPaint {
  /// A gray says nothing about which of two knobs this is.
  fileprivate var isColorful: Bool {
    let channels = [day.red, day.green, day.blue]
    return day.opacity > 0.5 && (channels.max() ?? 0) - (channels.min() ?? 0) > 0.235
  }
}
