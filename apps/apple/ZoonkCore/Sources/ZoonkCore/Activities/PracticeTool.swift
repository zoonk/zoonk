import Foundation

public protocol PracticeTool: Decodable, Sendable {
  static var template: String { get }
  var explores: Bool { get }
  var requestsFeedback: Bool { get }
  func complete(_ answer: ActivityAnswer) -> Bool
  func distance(_ answer: ActivityAnswer?) -> Double
  func retry(_ answer: ActivityAnswer) -> ActivityAnswer?
  func advance(_ answer: ActivityAnswer?) -> ActivityAnswer?
}

extension PracticeTool {
  public var explores: Bool { false }
  public var requestsFeedback: Bool { false }
  public func retry(_ answer: ActivityAnswer) -> ActivityAnswer? { nil }
  public func advance(_ answer: ActivityAnswer?) -> ActivityAnswer? { nil }
}

extension ActivityStepContent {
  private static let tools: [any PracticeTool.Type] = [
    BoardFields.self, MarkTextFields.self, PlayFields.self, RegionFields.self, SheetFields.self,
    ShortWritingFields.self, SketchFields.self, SpeakFields.self,
  ]

  public var tool: (any PracticeTool)? {
    guard practice != nil, let type = Self.tools.first(where: { $0.template == template }) else {
      return nil
    }
    return try? fields(as: type)
  }
}
