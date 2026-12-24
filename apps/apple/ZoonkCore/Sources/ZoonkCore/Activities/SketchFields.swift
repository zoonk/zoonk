import Foundation

public struct SketchFields: PracticeTool {
  public static let template = "sketch"
  public struct Picture: Decodable, Sendable { public let alt: String }
  public let reference, construction: Picture
  public let comparison: String
  public var explores: Bool { true }
  public var requestsFeedback: Bool { true }
  public struct Point: Codable, Sendable, Equatable {
    public let x, y: Double
    public init(x: Double, y: Double) {
      self.x = (min(1, max(0, x)) * 1000).rounded() / 1000
      self.y = (min(1, max(0, y)) * 1000).rounded() / 1000
    }
  }
  public typealias Strokes = [[Point]]
  public static func strokes(_ answer: ActivityAnswer?) -> Strokes {
    (try? answer?.value["strokes"]?.decode(as: Strokes.self)) ?? []
  }
  public static func answer(_ strokes: Strokes) -> ActivityAnswer? {
    guard !strokes.isEmpty, let value = try? JSONValue(encoding: strokes) else { return nil }
    return ActivityAnswer(value: .object(["kind": .string(template), "strokes": value]))
  }
  /// How much is left to draw before there's something to look at.
  private func distance(_ answer: ActivityAnswer?) -> Double {
    if answer?.value["kind"] == .string("sketchPhoto") { return 0 }
    var remaining = 0.5
    for line in Self.strokes(answer) {
      for (a, b) in zip(line, line.dropFirst()) { remaining -= hypot(a.x - b.x, a.y - b.y) }
    }
    return max(0, remaining)
  }
  public func complete(_ answer: ActivityAnswer) -> Bool { distance(answer) == 0 }
}
