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

/// The ways people do something, the company's product last.
public struct WaysToCompare: Codable, Hashable, Sendable {
  public struct Way: Codable, Hashable, Sendable {
    public let name: String
    public let goodFor: String
    public let stopsAt: String
  }

  public let others: [Way]
  public let ours: Way
}

/// The way into a company's product, on its lesson's last screen: a page, a phone number or an
/// address to write to.
public struct ProductAction: Codable, Hashable, Sendable {
  public let label: String
  public let url: String
}
