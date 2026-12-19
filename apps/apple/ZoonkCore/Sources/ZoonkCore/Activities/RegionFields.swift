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

  private static let maps: [String: [String: String]] = {
    guard let url = Bundle.module.url(forResource: "map-regions", withExtension: "json"),
      let data = try? Data(contentsOf: url),
      let maps = try? JSONDecoder().decode([String: [String: String]].self, from: data)
    else { return [:] }
    return maps
  }()

  public static func names(_ map: String) -> [String: String] { maps[map] ?? [:] }

  public func complete(_ answer: ActivityAnswer) -> Bool {
    guard answer.kind == "selection", let ids = answer.ids, ids.count == target.count,
      Set(ids).count == ids.count
    else { return false }
    return ids.allSatisfy { Self.maps[baseMapId]?[$0] != nil }
  }

  public func matches(_ answer: ActivityAnswer) -> Bool {
    complete(answer) && (answer.ids ?? []).allSatisfy(target.ids.contains)
  }

  public func distance(_ answer: ActivityAnswer?) -> Double {
    Double(target.count - (answer?.ids?.count ?? 0))
  }
}
