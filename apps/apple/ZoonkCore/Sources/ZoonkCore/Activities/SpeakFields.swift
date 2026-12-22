public struct SpeakFields: PracticeTool {
  public static let template = "speak"
  public let situation, sample: String
  public var explores: Bool { true }
  public var requestsFeedback: Bool { true }
  public func complete(_ answer: ActivityAnswer) -> Bool {
    answer.pairs?["transcript"]?.isEmpty == false
  }
  public func distance(_ answer: ActivityAnswer?) -> Double { answer.map(complete) == true ? 0 : 1 }
}
