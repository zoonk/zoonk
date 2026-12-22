import Foundation

public struct LessonPlace: Codable, Hashable, Sendable {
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

  public struct Retry: Codable, Hashable, Sendable {
    public let draft: PracticeDraft?
    public let revision, round: Int
    public let stepId: String

    package init(draft: PracticeDraft?, revision: Int, round: Int, stepId: String) {
      self.draft = draft
      self.revision = revision
      self.round = round
      self.stepId = stepId
    }
  }

  public var retry: Retry?

  public enum PracticeView: String, Codable, Sendable {
    case bridge, exercise, debrief
  }
  public package(set) var view: PracticeView?
  public package(set) var round: Int?
  public package(set) var draft: PracticeDraft?

  public let atMap: Bool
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

public struct PracticeDraft: Codable, Hashable, Sendable {
  public let answer: ActivityAnswer?
  public let revision, shown: Int
  public let work: [String: String]

  public init?(answer: ActivityAnswer?, revision: Int, shown: Int, work: [String: String]) {
    self.answer = answer
    self.revision = revision
    self.shown = shown
    self.work = work
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.withoutEscapingSlashes]
    guard revision > 0, revision <= 9_007_199_254_740_991, (0...100).contains(shown),
      let encoded = try? encoder.encode(self), encoded.count <= 49_152
    else { return nil }
  }

  public func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(answer, forKey: .answer)
    try container.encode(revision, forKey: .revision)
    try container.encode(shown, forKey: .shown)
    try container.encode(work, forKey: .work)
  }
}
