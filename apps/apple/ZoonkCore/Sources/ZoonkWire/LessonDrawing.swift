import Foundation

public struct DrawingArea: Codable, Hashable, Sendable {
  public let x, y, width, height: Double

  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

public struct DrawingShape: Codable, Hashable, Sendable {
  public enum Kind: String, Codable, Hashable, Sendable {
    case box, image, path, text
  }

  public enum Cap: String, Codable, Hashable, Sendable {
    case round, square
  }

  public enum Join: String, Codable, Hashable, Sendable {
    case bevel, round
  }

  public enum Anchor: String, Codable, Hashable, Sendable {
    case end, middle
  }

  public enum Face: String, Codable, Hashable, Sendable {
    case mono, serif
  }

  public struct Clip: Codable, Hashable, Sendable {
    public let x, y, width, height: Double
    public let round: Double?
  }

  public struct Point: Codable, Hashable, Sendable {
    public let x, y: Double
  }

  public struct Halo: Codable, Hashable, Sendable {
    public let color: Int
    public let width: Double
  }

  public let kind: Kind
  public let id: String
  public let x, y, width, height: Double?
  public let clip: Clip?
  public let detail: Bool?
  public let opacity: Double?
  public let pivot: Point?
  public let turn: Double?

  public let fill, stroke: Int?
  public let strokeWidth: Double?
  public let dash: [Double]?
  @IfKnown public var cap: Cap?
  @IfKnown public var join: Join?

  public let round: Double?
  public let corners: [Double]?
  public let outline: String?

  public let icon: String?
  public let gray: Bool?

  public let text: String?
  public let color: Int?
  public let size: Double?
  public let weight: Int?
  public let underline: Bool?
  public let halo: Halo?
  @IfKnown public var anchor: Anchor?
  @IfKnown public var font: Face?
}

public struct DrawingPicture: Codable, Hashable, Sendable {
  public struct Spot: Codable, Hashable, Sendable {
    public let id: String
    public let x, y, width, height, round: Double
  }

  public let shapes: [Int]
  public let spots: [Spot]
}

public struct DrawingMove: Codable, Hashable, Sendable, Identifiable {
  public enum Kind: String, Codable, Hashable, Sendable {
    case drag, tap
  }

  public struct Stop: Codable, Hashable, Sendable {
    public let label: String
    public let to: Int
  }

  public let id: String
  public let label: String
  public let kind: Kind
  public let to: Int?
  public let stops: [Stop]?
}

public enum DrawingSound: String, CaseIterable, Codable, Hashable, Sendable {
  case click, ding, dong, pop, thud
}

public struct DrawingPlace: Codable, Hashable, Sendable {
  public struct Frame: Codable, Hashable, Sendable {
    public let picture: Int
    public let ms: Double
    @IfKnown public var sound: DrawingSound?
    public let steady: Bool?
  }

  public let picture: Int
  public let film: [Frame]
  public let half: Bool?
  public let label: String
  public let moves: [DrawingMove]
}

/// One that holds a kind of shape or move this version doesn't know is read as none at all: a part
/// left out could be what the lesson is about.
public struct LessonDrawing: Codable, Hashable, Sendable, Identifiable {
  public struct Color: Codable, Hashable, Sendable {
    public let day, night: String?
  }

  public let id: String
  public let width, height: Double
  public let colors: [Color]
  public let shapes: [DrawingShape]
  public let pictures: [DrawingPicture]
  public let places: [DrawingPlace]
  /// Nil while an icon isn't drawn yet.
  public let icons: [String: LessonIcon?]
}
