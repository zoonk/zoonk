import Foundation

public struct RegionFields: PracticeTool {
  public static let template = "mapExplorer"

  public struct Target: Hashable, Decodable, Sendable {
    public struct Entry: Hashable, Decodable, Sendable {
      public let id: String
      public let category: String?
      public let value: Double?
    }
    public let count: Int
    public let ids: [String]
    public let legend: [Entry]?
    public let unit: String?

    public func tapping(_ id: String, picked: [String]) -> [String] {
      if picked.contains(id) { return picked.filter { $0 != id } }
      return Array(picked.prefix(count - 1)) + [id]
    }
  }

  public let baseMapId: String
  public let target: Target

  public struct Region: Decodable, Sendable {
    public enum Position: String, Decodable, Sendable {
      case topLeft, topCenter, topRight, middleLeft, center, middleRight, bottomLeft, bottomCenter,
        bottomRight
    }
    public let id, name: String
    public let position: Position
    public let ordinal: Int?
  }

  private static let maps: [String: [Region]] = {
    guard let url = Bundle.module.url(forResource: "map-regions", withExtension: "json"),
      let data = try? Data(contentsOf: url),
      let maps = try? JSONDecoder().decode([String: [Region]].self, from: data)
    else { return [:] }
    return maps
  }()

  public static func regions(_ map: String) -> [Region] { maps[map] ?? [] }

  public static func names(_ map: String) -> [String: String] {
    Dictionary(uniqueKeysWithValues: regions(map).map { ($0.id, $0.name) })
  }

  public func complete(_ answer: ActivityAnswer) -> Bool {
    guard answer.kind == "selection", let ids = answer.ids, ids.count == target.count,
      Set(ids).count == ids.count
    else { return false }
    return Set(ids).isSubset(of: Self.regions(baseMapId).map(\.id))
  }

  public func matches(_ answer: ActivityAnswer) -> Bool {
    complete(answer) && (answer.ids ?? []).allSatisfy(target.ids.contains)
  }

  public func distance(_ answer: ActivityAnswer?) -> Double {
    Double(target.count - (answer?.ids?.count ?? 0))
  }
}
