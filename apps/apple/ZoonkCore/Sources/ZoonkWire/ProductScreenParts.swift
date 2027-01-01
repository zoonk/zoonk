import Foundation

/// A part of a picture, as shares of the whole picture's width and height from its top left.
public struct PictureArea: Codable, Hashable, Sendable {
  public static let whole = PictureArea(x: 0, y: 0, width: 1, height: 1)

  public let x: Double
  public let y: Double
  public let width: Double
  public let height: Double

  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

public struct WaysToCompare: Codable, Hashable, Sendable {
  public struct Way: Codable, Hashable, Sendable {
    public let name: String
    public let goodFor: String
    public let stopsAt: String
  }

  public let others: [Way]
  public let ours: Way
}

public struct ProductAction: Codable, Hashable, Sendable {
  public let label: String
  public let url: String
}

/// The page of its host's player, which starts at the right second and plays by itself.
public struct ProductVideo: Codable, Hashable, Sendable {
  public let url: URL

  public init(url: URL) { self.url = url }
}
