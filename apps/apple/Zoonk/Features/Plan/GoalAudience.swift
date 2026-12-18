import Foundation

struct GoalAudience: Codable, Equatable, Sendable {
  enum Audience: String, Codable, Sendable {
    case general
    case practitioner
  }

  let built: Audience
  /// The learner's own choice, which no later reading of their background overrides.
  var choice: Audience?
  var switching: Audience?

  var shown: Audience { switching ?? built }
}

extension GoalAudience {
  init?(_ payload: (some Encodable)?) {
    guard let payload, let row = try? PracticeJSON.recode(payload, as: GoalAudience.self) else {
      return nil
    }

    self = row
  }
}
