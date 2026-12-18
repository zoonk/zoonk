import Foundation

/// Core's `shapes` drawing, as a `formulaModel` and a situation's `drawing` view carry it:
/// primitives in a 320 × 200 frame whose numbers are expressions over the values they're drawn at.
public struct ModelShapes: Codable, Hashable, Sendable {
  public static let width = 320.0
  public static let height = 200.0

  public enum Tone: String, Codable, Hashable, Sendable {
    case accent, background, ink, secondary
  }

  public struct When: Codable, Hashable, Sendable {
    public let name: String
    public let values: [Double]
  }

  public struct Item: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Hashable, Sendable {
      case line, rectangle, ellipse, text
    }

    public let kind: Kind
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
