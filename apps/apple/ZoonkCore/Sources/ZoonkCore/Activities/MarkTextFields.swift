import Foundation

public struct MarkTextFields: PracticeTool {
  public static let template = "markText"

  public struct Passage: Decodable, Sendable, Identifiable {
    public struct Target: Decodable, Sendable {
      public let reason: String
      public let side: String?
    }
    public let id, text: String
    public let occurrence: Int?
    public let target: Target?
  }

  public let title, author: String?
  public let excerpt: String
  public let passages: [Passage]
  public var targets: [String] { passages.filter { $0.target != nil }.map(\.id) }

  public func complete(_ answer: ActivityAnswer) -> Bool {
    guard answer.kind == "selection", let ids = answer.ids else { return false }
    return ids.count == targets.count && Set(ids).count == ids.count
      && Set(ids).isSubset(of: passages.map(\.id))
  }

  public func distance(_ answer: ActivityAnswer?) -> Double {
    Double(Set(targets).symmetricDifference(answer?.ids ?? []).count)
  }
}
