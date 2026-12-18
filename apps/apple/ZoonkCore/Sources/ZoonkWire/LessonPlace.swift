import Foundation

public struct LessonPlace: Codable, Hashable, Sendable {
  /// A chapter case's confirmed decisions in order, empty after the introduction.
  public struct Case: Codable, Hashable, Sendable {
    package var choices: [SituationChoice]
    package let stepId: String

    package init(choices: [SituationChoice], stepId: String) {
      self.choices = choices
      self.stepId = stepId
    }

    public func encode(to encoder: Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)
      try container.encode(choices.map(\.sent), forKey: .choices)
      try container.encode(stepId, forKey: .stepId)
    }
  }

  public struct Example: Codable, Hashable, Sendable {
    package let shown: Int
    package let stepId: String

    package init(shown: Int, stepId: String) {
      self.shown = shown
      self.stepId = stepId
    }
  }

  /// The generated encoder omits nil optionals. A reveal without a guess requires an explicit null.
  public struct Guess: Codable, Hashable, Sendable {
    package let optionId: String?
    package let stepId: String

    package init(optionId: String?, stepId: String) {
      self.optionId = optionId
      self.stepId = stepId
    }

    public func encode(to encoder: Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)
      try container.encode(optionId, forKey: .optionId)
      try container.encode(stepId, forKey: .stepId)
    }
  }

  public struct Missing: Codable, Hashable, Sendable {
    package let pictureReady: Bool
    package let stepId: String

    package init(pictureReady: Bool, stepId: String) {
      self.pictureReady = pictureReady
      self.stepId = stepId
    }
  }

  package let atMap: Bool
  package var cases: [Case] = []
  package var examples: [Example] = []
  package var guesses: [Guess] = []
  package var missing: [Missing] = []
  package var samples: [String] = []
  public let stepId: String

  package init(atMap: Bool, stepId: String) {
    self.atMap = atMap
    self.stepId = stepId
  }
}
