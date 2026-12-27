import CoreGraphics
import Foundation

public struct DrawnColor: Hashable, Sendable {
  public var red, green, blue, opacity: Double

  static let none = DrawnColor(red: 0, green: 0, blue: 0, opacity: 0)

  init(red: Double, green: Double, blue: Double, opacity: Double) {
    self.red = red
    self.green = green
    self.blue = blue
    self.opacity = opacity
  }

  init(hex: String?) {
    guard let hex, let value = UInt32(hex.dropFirst(), radix: 16) else {
      self = .none
      return
    }

    let channel = { (shift: UInt32) in Double((value >> shift) & 0xFF) / 255 }
    self.init(red: channel(24), green: channel(16), blue: channel(8), opacity: channel(0))
  }

  fileprivate var clear: DrawnColor {
    DrawnColor(red: red, green: green, blue: blue, opacity: 0)
  }

  fileprivate func mixed(with other: DrawnColor, _ t: Double) -> DrawnColor {
    DrawnColor(
      red: red.mixed(with: other.red, t), green: green.mixed(with: other.green, t),
      blue: blue.mixed(with: other.blue, t), opacity: opacity.mixed(with: other.opacity, t))
  }
}

public struct DrawnPaint: Hashable, Sendable {
  public let day, night: DrawnColor

  fileprivate var clear: DrawnPaint { DrawnPaint(day: day.clear, night: night.clear) }

  /// Coming from nothing or going to it, a color fades as itself.
  fileprivate static func mixed(_ from: DrawnPaint?, _ to: DrawnPaint?, _ t: Double) -> DrawnPaint?
  {
    guard let start = from ?? to?.clear, let end = to ?? from?.clear else { return nil }
    return DrawnPaint(
      day: start.day.mixed(with: end.day, t), night: start.night.mixed(with: end.night, t))
  }
}

/// An outline's steps, with its numbers apart so two with the same steps can bend into each other.
public struct DrawnOutline: Hashable, Sendable {
  public enum Step: Hashable, Sendable {
    case move, line, curve, close

    var count: Int {
      switch self {
      case .move, .line: 2
      case .curve: 6
      case .close: 0
      }
    }
  }

  public let steps: [Step]
  public fileprivate(set) var numbers: [Double]

  init?(_ text: String) {
    var steps: [Step] = []
    var numbers: [Double] = []

    var rest = text[...]

    while let command = rest.popFirst() {
      let words = rest.prefix { !"MLCZ".contains($0) }
      rest = rest[words.endIndex...]
      let values = words.split(separator: " ").compactMap { Double($0) }
      let step: Step =
        switch command {
        case "M": .move
        case "L": .line
        case "C": .curve
        default: .close
        }
      let count = step == .close ? 1 : values.count / step.count
      guard values.count == count * step.count, count > 0 else { return nil }

      numbers += values
      steps.append(step)
      // More points after a move are lines.
      steps += Array(repeating: step == .move ? .line : step, count: count - 1)
    }

    self.steps = steps
    self.numbers = numbers
  }

  public var path: CGPath {
    let path = CGMutablePath()
    var at = 0

    func point() -> CGPoint {
      defer { at += 2 }
      return CGPoint(x: numbers[at], y: numbers[at + 1])
    }

    for step in steps {
      switch step {
      case .move: path.move(to: point())
      case .line: path.addLine(to: point())
      case .curve:
        let (first, second) = (point(), point())
        path.addCurve(to: point(), control1: first, control2: second)
      case .close: path.closeSubpath()
      }
    }

    return path
  }
}

/// A shape on its way from one picture to the next: its colors are colors by now, and its outline
/// is numbers.
public struct PaintedShape: Equatable, Sendable {
  /// What never changes on the way.
  public final class Traits: Equatable, Sendable {
    public let kind: DrawingShape.Kind
    public let cap: DrawingShape.Cap?
    public let join: DrawingShape.Join?
    public let dash: [Double]
    public let icon: String?
    public let isGray: Bool
    public let anchor: DrawingShape.Anchor?
    public let face: DrawingShape.Face?
    public let weight: Int
    public let isUnderlined: Bool
    let isDetail: Bool

    init(_ shape: DrawingShape) {
      kind = shape.kind
      cap = shape.cap
      join = shape.join
      dash = shape.dash ?? []
      icon = shape.icon
      isGray = shape.gray == true
      anchor = shape.anchor
      face = shape.font
      weight = shape.weight ?? 400
      isUnderlined = shape.underline == true
      isDetail = shape.detail == true
    }

    public static func == (a: Traits, b: Traits) -> Bool { a === b }
  }

  public let id: String
  public let traits: Traits
  public fileprivate(set) var frame: CGRect
  public fileprivate(set) var opacity: Double
  /// Degrees, clockwise.
  public fileprivate(set) var turn: Double
  public fileprivate(set) var pivot: CGPoint?
  public fileprivate(set) var clip: CGRect?
  public fileprivate(set) var clipRound: Double
  /// From the top left, clockwise.
  public fileprivate(set) var corners: [Double]
  public fileprivate(set) var fill: DrawnPaint?
  public fileprivate(set) var stroke: DrawnPaint?
  public fileprivate(set) var strokeWidth: Double
  public fileprivate(set) var outline: DrawnOutline?
  public fileprivate(set) var text: String
  public fileprivate(set) var size: Double
  public fileprivate(set) var color: DrawnPaint?
  public fileprivate(set) var halo: DrawnPaint?
  public fileprivate(set) var haloWidth: Double

  /// The thing with an id it belongs to, which a move touches.
  public var owner: Substring { id.prefix { $0 != "/" } }

  /// What it turns around.
  public var center: CGPoint { pivot ?? CGPoint(x: frame.midX, y: frame.midY) }

  init(_ shape: DrawingShape, paints: [DrawnPaint]) {
    let paint = { (index: Int?) in index.flatMap { paints.indices.contains($0) ? paints[$0] : nil }
    }

    id = shape.id
    traits = Traits(shape)
    frame = CGRect(
      x: shape.x ?? 0, y: shape.y ?? 0, width: max(0, shape.width ?? 0),
      height: max(0, shape.height ?? 0))
    opacity = shape.opacity ?? 1
    turn = shape.turn ?? 0
    pivot = shape.pivot.map { CGPoint(x: $0.x, y: $0.y) }
    clip = shape.clip.map { CGRect(x: $0.x, y: $0.y, width: $0.width, height: $0.height) }
    clipRound = shape.clip?.round ?? 0
    corners = shape.corners ?? Array(repeating: shape.round ?? 0, count: 4)
    fill = paint(shape.fill)
    stroke = paint(shape.stroke)
    strokeWidth = shape.strokeWidth ?? 1
    outline = shape.outline.flatMap(DrawnOutline.init)
    text = shape.text ?? ""
    size = shape.size ?? 0
    color = paint(shape.color)
    halo = paint(shape.halo?.color)
    haloWidth = shape.halo?.width ?? 0
  }

  func withoutLine() -> PaintedShape {
    var shape = self
    shape.stroke = nil
    return shape
  }

  func faded(_ share: Double) -> PaintedShape {
    var shape = self
    shape.opacity *= share
    return shape
  }

  /// Whether one can turn into the other by moving, growing and changing color.
  func becomes(_ other: PaintedShape) -> Bool {
    guard traits.kind == other.traits.kind else { return false }

    return switch traits.kind {
    case .box: true
    case .image: traits.icon == other.traits.icon
    case .path: outline?.steps == other.outline?.steps
    case .text: text == other.text || (Self.isAmount(text) && Self.isAmount(other.text))
    }
  }

  /// A number with a few letters around it, such as "R$ 300", counts on from one to the next.
  private static func isAmount(_ text: String) -> Bool {
    text.wholeMatch(of: /\D{0,12}\d[\d.,]*\D{0,8}/) != nil
  }

  func mixed(with other: PaintedShape, _ t: Double) -> PaintedShape {
    var shape = other
    shape.frame = frame.mixed(with: other.frame, t)
    shape.opacity = opacity.mixed(with: other.opacity, t)
    shape.turn = turn.mixed(with: other.turn, t)
    shape.size = size.mixed(with: other.size, t)
    shape.corners = zip(corners, other.corners).map { $0.mixed(with: $1, t) }
    shape.fill = .mixed(fill, other.fill, t)
    shape.stroke = .mixed(stroke, other.stroke, t)
    shape.color = .mixed(color, other.color, t)
    shape.halo = .mixed(halo, other.halo, t)

    if stroke != nil {
      shape.strokeWidth =
        other.stroke == nil ? strokeWidth : strokeWidth.mixed(with: other.strokeWidth, t)
    }

    if let from = outline, let to = other.outline, from != to {
      shape.outline?.numbers = zip(from.numbers, to.numbers).map { $0.mixed(with: $1, t) }
    }

    if let from = clip, let to = other.clip {
      shape.clip = from.mixed(with: to, t)
      shape.clipRound = clipRound.mixed(with: other.clipRound, t)
    }

    if let from = pivot, let to = other.pivot {
      shape.pivot = CGPoint(x: from.x.mixed(with: to.x, t), y: from.y.mixed(with: to.y, t))
    }

    if t < 0.5 { shape.text = text }
    return shape
  }
}

extension Double {
  fileprivate func mixed(with other: Double, _ t: Double) -> Double {
    self == other ? other : self + (other - self) * t
  }
}

extension CGFloat {
  fileprivate func mixed(with other: CGFloat, _ t: Double) -> CGFloat {
    self == other ? other : self + (other - self) * t
  }
}

extension CGRect {
  fileprivate func mixed(with other: CGRect, _ t: Double) -> CGRect {
    CGRect(
      x: minX.mixed(with: other.minX, t), y: minY.mixed(with: other.minY, t),
      width: width.mixed(with: other.width, t), height: height.mixed(with: other.height, t))
  }
}
