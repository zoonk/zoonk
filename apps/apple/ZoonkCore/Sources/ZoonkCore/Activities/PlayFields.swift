/// Only what says a set is finished; a canvas draws from the step's `PlayScore`.
public struct PlayFields: PracticeTool {
  public struct Part: Decodable, Hashable, Sendable {
    public let key: String
  }

  public static let template = "play"
  public let parts: [Part]
  public var explores: Bool { true }

  public func complete(_ answer: ActivityAnswer) -> Bool {
    guard let played = answer.played else { return false }
    return played.parts.count == parts.count
      && Set(played.parts.map(\.key)) == Set(parts.map(\.key))
  }

  public func distance(_ answer: ActivityAnswer?) -> Double {
    Double(parts.count - (answer?.played?.parts.count ?? 0))
  }
}
