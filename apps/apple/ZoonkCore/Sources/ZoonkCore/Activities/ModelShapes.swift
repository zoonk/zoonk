import Foundation

public struct ModelShapes: Decodable, Hashable, Sendable {
  public static let width = 320.0
  public static let height = 200.0

  public enum Tone: String, Decodable, Hashable, Sendable {
    case accent, background, highlight, ink, secondary
  }

  public struct When: Decodable, Hashable, Sendable {
    public let name: String
    public let values: [Double]
  }

  public struct Layer: Decodable, Hashable, Sendable {
    public let path: String
    public let color: String
    public let stroke: Double
  }
  public struct Item: Decodable, Hashable, Sendable {
    public enum Kind: String, Decodable, Hashable, Sendable {
      case line, rectangle, ellipse, text, part
    }

    public let kind: Kind
    public let layers: [Layer]?
    /// A line's head at (x2, y2): a vector, a force, a flow.
    public let arrow: Bool?
    public let description: String?
    public let opacity: String?
    public let tone: Tone?
    /// A spectrum's line, in nanometres: drawn in the color of its wavelength.
    public let wavelength: Double?
    public let when: When?
    public let x: String
    public let y: String
    public let x2: String?
    public let y2: String?
    public let width: String?
    public let height: String?
    public let rx: String?
    public let ry: String?
    public let size: String?
    public let text: String?
  }

  public let alt: String
  public let items: [Item]
}

extension ModelShapes {
  public struct Drawn: Hashable, Sendable {
    public enum Shape: Hashable, Sendable {
      case part([Layer])
      case line(x2: Double, y2: Double, arrow: Bool)
      case rectangle(width: Double, height: Double)
      case ellipse(rx: Double, ry: Double)
      case text(size: Double, text: String)
    }

    public let shape: Shape
    public let description: String?
    public let opacity: Double
    public let tone: Tone
    /// Set for a spectrum's line, in place of its tone.
    public let color: SpectralColor.RGB?
    public let x: Double
    public let y: Double

  }

  private static func inside(_ x: Double, _ y: Double) -> Bool {
    x >= 0 && x <= width && y >= 0 && y <= height
  }

  private static func draw(_ item: Item, _ values: [String: Double]) -> Drawn? {
    let number = { (source: String?) in
      source.flatMap { ActivityExpression.evaluate($0, variables: values) } ?? .nan
    }

    let x = number(item.x)
    let y = number(item.y)
    let opacity = number(item.opacity ?? "1")

    guard inside(x, y), opacity >= 0, opacity <= 1 else {
      return nil
    }

    let shape: Drawn.Shape

    switch item.kind {
    case .part:
      guard let layers = item.layers else { return nil }
      shape = .part(layers)
    case .line:
      let (x2, y2) = (number(item.x2), number(item.y2))
      guard inside(x2, y2) else { return nil }
      shape = .line(x2: x2, y2: y2, arrow: item.arrow == true)
    case .rectangle:
      let (width, height) = (number(item.width), number(item.height))
      guard width > 0, height > 0, inside(x + width, y + height) else { return nil }
      shape = .rectangle(width: width, height: height)
    case .ellipse:
      let (rx, ry) = (number(item.rx), number(item.ry))
      guard rx > 0, ry > 0, inside(x - rx, y - ry), inside(x + rx, y + ry) else { return nil }
      shape = .ellipse(rx: rx, ry: ry)
    case .text:
      let size = number(item.size)
      guard size > 0, size <= y, let text = item.text else { return nil }
      shape = .text(size: size, text: text)
    }

    return Drawn(
      shape: shape, description: item.description, opacity: opacity, tone: item.tone ?? .accent,
      color: item.wavelength.map { SpectralColor.color(nm: $0) }, x: x, y: y)
  }

  /// What shows for these values, or nil when any visible primitive leaves the frame or nothing is
  /// visible: the model then draws nothing rather than a broken picture.
  public func draw(_ values: [String: Double]) -> [Drawn]? {
    let visible = items.filter { item in
      guard let when = item.when else { return true }
      return when.values.contains { values[when.name] == $0 }
    }

    var drawn: [Drawn] = []

    for item in visible {
      guard let shape = Self.draw(item, values) else { return nil }
      drawn.append(shape)
    }

    let shown = drawn.filter { $0.opacity > 0 }
    return shown.isEmpty ? nil : shown
  }
}
