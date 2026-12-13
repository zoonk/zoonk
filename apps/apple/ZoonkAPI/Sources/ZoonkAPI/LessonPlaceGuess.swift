import Foundation

/// The generated encoder omits nil optionals. A reveal without a guess requires an explicit null.
public struct LessonPlaceGuess: Codable, Hashable, Sendable {
  public let optionId: String?
  public let stepId: String

  public init(optionId: String?, stepId: String) {
    self.optionId = optionId
    self.stepId = stepId
  }

  public func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(optionId, forKey: .optionId)
    try container.encode(stepId, forKey: .stepId)
  }
}
