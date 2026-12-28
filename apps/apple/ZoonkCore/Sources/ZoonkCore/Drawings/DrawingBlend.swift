import Foundation

/// One picture on its way into the next, by the prototype's rules: a shape with the same id in both
/// moves, grows and changes color, and the rest fades. The pairs are found once, so a frame only
/// mixes numbers.
public struct DrawingBlend: Sendable {
  private enum Part: Sendable {
    case arrives(PaintedShape)
    case changes(PaintedShape, PaintedShape)
    case leaves(PaintedShape)
    /// A figure melts into the next: the new one comes over the old, which leaves once it's covered.
    case melts(PaintedShape, PaintedShape)
    /// Words never sit on other words: the old ones leave before the new ones come.
    case rewords(PaintedShape, PaintedShape)
  }

  public let from, to: [PaintedShape]
  private let parts: [Part]

  public init(from: [PaintedShape], to: [PaintedShape]) {
    self.from = from
    self.to = to

    let was = Dictionary(from.map { ($0.id, $0) }, uniquingKeysWith: { _, last in last })
    let place = Dictionary(
      to.enumerated().map { ($1.id, $0) }, uniquingKeysWith: { first, _ in first })

    // What's gone leaves from where it was in the pile, right over what it lay on.
    var gone: [Int: [Part]] = [:]
    var under = -1

    for shape in from {
      if let index = place[shape.id] {
        under = index
      } else {
        gone[under, default: []].append(.leaves(shape))
      }
    }

    var parts = gone[-1] ?? []

    for (index, shape) in to.enumerated() {
      if let old = was[shape.id] {
        if old.becomes(shape) {
          parts.append(.changes(old, shape))
        } else if old.traits.kind == .text || shape.traits.kind == .text {
          parts.append(.rewords(old, shape))
        } else {
          parts.append(.melts(old, shape))
        }
      } else {
        parts.append(.arrives(shape))
      }

      parts += gone[index] ?? []
    }

    self.parts = parts
  }

  public func shapes(at t: Double) -> [PaintedShape] {
    if t <= 0 { return from }
    if t >= 1 { return to }

    var shapes: [PaintedShape] = []
    shapes.reserveCapacity(parts.count + 8)

    for part in parts {
      switch part {
      case .arrives(let shape):
        shapes.append(shape.faded(t))
      case .changes(let old, let new):
        shapes.append(old.mixed(with: new, t))
      case .leaves(let shape):
        shapes.append(shape.faded(max(0, 1 - t * 2)))
      case .melts(let old, let new):
        shapes.append(old.faded(min(1, (1 - t) * 2)))
        shapes.append(new.faded(min(1, t * 2)))
      case .rewords(let old, let new):
        shapes.append(old.faded(max(0, 1 - t * 2.5)))
        shapes.append(new.faded(max(0, (t - 0.4) / 0.6)))
      }
    }

    return shapes
  }
}

/// Pictures one after the other, by how long each change takes.
public struct DrawingMotion: Sendable {
  public struct Step: Sendable {
    public let shapes: [PaintedShape]
    public let seconds: Double
    public let isSteady: Bool
    public let sound: DrawingSound?

    public init(
      _ shapes: [PaintedShape], seconds: Double, isSteady: Bool = false, sound: DrawingSound? = nil
    ) {
      self.shapes = shapes
      self.seconds = max(0.016, seconds)
      self.isSteady = isSteady
      self.sound = sound
    }
  }

  private let steps: [Step]
  private let blends: [DrawingBlend]
  public let end: [PaintedShape]
  public let seconds: Double

  public init(from shapes: [PaintedShape], _ steps: [Step]) {
    self.steps = steps
    blends = zip([shapes] + steps.map(\.shapes), steps).map {
      DrawingBlend(from: $0, to: $1.shapes)
    }
    end = steps.last?.shapes ?? shapes
    seconds = steps.reduce(0) { $0 + $1.seconds }
  }

  public var sounds: [(at: Double, sound: DrawingSound)] {
    var at = 0.0
    var sounds: [(at: Double, sound: DrawingSound)] = []

    for step in steps {
      if let sound = step.sound { sounds.append((at, sound)) }
      at += step.seconds
    }

    return sounds
  }

  public func shapes(at elapsed: Double) -> [PaintedShape] {
    var left = max(0, elapsed)

    for (step, blend) in zip(steps, blends) {
      if left < step.seconds {
        let t = left / step.seconds
        return blend.shapes(at: step.isSteady ? t : Self.smooth(t))
      }
      left -= step.seconds
    }

    return end
  }

  private static func smooth(_ t: Double) -> Double {
    t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) * (2 - 2 * t) / 2
  }
}
