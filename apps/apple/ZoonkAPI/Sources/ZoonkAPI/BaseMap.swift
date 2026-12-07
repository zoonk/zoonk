import Foundation

/// A `mapExplorer`'s map as a step sends it: which drawing (`GET /base-maps/{baseMapId}`) and each
/// place already projected onto it.
public struct ActivityBaseMap: Codable, Hashable, Sendable {
  public struct Place: Codable, Hashable, Sendable {
    public let id: String
    public let x: Double
    public let y: Double

    public init(id: String, x: Double, y: Double) {
      self.id = id
      self.x = x
      self.y = y
    }
  }

  public let baseMapId: String
  public let places: [Place]

  public init(baseMapId: String, places: [Place]) {
    self.baseMapId = baseMapId
    self.places = places
  }
}

/// A base map's drawing (`GET /base-maps/{baseMapId}`): shapes in the drawing's own units (`width`
/// by `height`), paths as SVG path data, each region with its box.
public struct BaseMapGeometry: Codable, Hashable, Sendable {
  public enum Tone: String, Codable, Hashable, Sendable {
    case context, focus, groupA, groupB, groupC
  }

  public struct Box: Codable, Hashable, Sendable {
    public let height: Double
    public let width: Double
    public let x: Double
    public let y: Double
  }

  public struct Region: Codable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let path: String
    public let tone: Tone
    public let box: Box
  }

  public struct Street: Codable, Hashable, Sendable {
    public let name: String
    public let path: String
  }

  public struct Label: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Hashable, Sendable {
      case region, street
    }

    public let angle: Double
    public let key: String?
    public let kind: Kind
    public let text: String
    public let x: Double
    public let y: Double
  }

  public struct LegendItem: Codable, Hashable, Sendable {
    public let key: String
    public let tone: Tone
  }

  public let height: Double
  public let insets: [Box]
  public let labels: [Label]
  public let legend: [LegendItem]
  public let maxZoom: Double
  public let regions: [Region]
  public let sphere: String?
  public let streets: [Street]
  public let width: Double
}
