import Foundation

/// Core's `GoalAudience`: whom a learn goal's lessons are written for, and whether that's changing.
struct GoalAudience: Codable, Equatable, Sendable {
  enum Audience: String, Codable, Sendable {
    case general
    case practitioner
  }

  /// Whom the current lessons are written for.
  let built: Audience
  /// The learner's own choice, which no later reading of their background overrides.
  var choice: Audience?
  /// Shared with a country change: the goal has one rebuild.
  var rebuild: ContentCountry.Rebuild
  /// The audience a rebuild is writing new lessons for.
  var switching: Audience?

  /// What the learner's choice shows: the one being written, else the one written.
  var shown: Audience { switching ?? built }
}

extension GoalAudience {
  /// The generated row, whichever schema it came in.
  init?(_ payload: (some Encodable)?) {
    guard let payload, let row = try? PracticeJSON.recode(payload, as: GoalAudience.self) else {
      return nil
    }

    self = row
  }
}
