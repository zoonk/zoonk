import Foundation

/// Replaces the generated `LessonStepAnswer` (`typeOverrides`) so activities can send their own
/// answer types.
public enum LessonAnswer: Codable, Hashable, Sendable {
  public struct Pair: Codable, Hashable, Sendable {
    public let left: String
    public let right: String

    public init(left: String, right: String) {
      self.left = left
      self.right = right
    }
  }

  case hookGuess(optionId: String)
  case check(optionId: String)
  case typedAnswer(text: String)
  /// The transcript of a recording, or the typed fallback of a spoken screen.
  case spokenAnswer(text: String)
  case activity(ActivityAnswer)
  case challenge(choiceIds: [String])
  /// A situation's twist: the option picked (predict) or the moves made (plan). The run, the way
  /// back and a rule hold their moves here too, but only a twist is ever sent.
  case simulation(choices: [SituationChoice]?, optionId: String?)
  case multipleChoice(selectedOptionId: String)
  case translation(selectedOptionId: String)
  case fillBlank(userAnswers: [String])
  case reading(arrangedWords: [String])
  case reply(arrangedWords: [String])
  case listening(arrangedWords: [String])
  case matchColumns(userPairs: [Pair], mistakes: Int)
  /// An answer to a kind of screen this build doesn't know, given where it's known (the web, a newer
  /// app). It's read, so the rest of the response still plays, and never sent.
  case unsupported

  private enum CodingKeys: String, CodingKey {
    case answer, arrangedWords, choiceIds, choices, kind, mistakes, optionId, selectedOptionId, text
    case userAnswers, userPairs
  }

  /// A hook's guess is the player's alone: the server never records it.
  public var isRecorded: Bool {
    if case .hookGuess = self {
      return false
    }

    return true
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "check": self = .check(optionId: try container.decode(String.self, forKey: .optionId))
    case "typedAnswer": self = .typedAnswer(text: try container.decode(String.self, forKey: .text))
    case "spokenAnswer":
      self = .spokenAnswer(text: try container.decode(String.self, forKey: .text))
    case "activity": self = .activity(try container.decode(ActivityAnswer.self, forKey: .answer))
    case "challenge":
      self = .challenge(choiceIds: try container.decode([String].self, forKey: .choiceIds))
    case "multipleChoice":
      self = .multipleChoice(
        selectedOptionId: try container.decode(String.self, forKey: .selectedOptionId))
    case "translation":
      self = .translation(
        selectedOptionId: try container.decode(String.self, forKey: .selectedOptionId))
    case "fillBlank":
      self = .fillBlank(userAnswers: try container.decode([String].self, forKey: .userAnswers))
    case "reading":
      self = .reading(arrangedWords: try container.decode([String].self, forKey: .arrangedWords))
    case "reply":
      self = .reply(arrangedWords: try container.decode([String].self, forKey: .arrangedWords))
    case "listening":
      self = .listening(arrangedWords: try container.decode([String].self, forKey: .arrangedWords))
    case "matchColumns":
      self = .matchColumns(
        userPairs: try container.decode([Pair].self, forKey: .userPairs),
        mistakes: try container.decode(Int.self, forKey: .mistakes))
    case "simulation":
      self = .simulation(
        choices: try container.decodeIfPresent([SituationChoice].self, forKey: .choices),
        optionId: try container.decodeIfPresent(String.self, forKey: .optionId))
    case "hook":
      self = .hookGuess(optionId: try container.decode(String.self, forKey: .optionId))
    default:
      self = .unsupported
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .hookGuess(let optionId):
      try container.encode("hook", forKey: .kind)
      try container.encode(optionId, forKey: .optionId)
    case .check(let optionId):
      try container.encode("check", forKey: .kind)
      try container.encode(optionId, forKey: .optionId)
    case .typedAnswer(let text):
      try container.encode("typedAnswer", forKey: .kind)
      try container.encode(text, forKey: .text)
    case .spokenAnswer(let text):
      try container.encode("spokenAnswer", forKey: .kind)
      try container.encode(text, forKey: .text)
    case .activity(let answer):
      try container.encode("activity", forKey: .kind)
      try container.encode(answer, forKey: .answer)
    case .challenge(let choiceIds):
      try container.encode("challenge", forKey: .kind)
      try container.encode(choiceIds, forKey: .choiceIds)
    case .simulation(let choices, let optionId):
      try container.encode("simulation", forKey: .kind)
      try container.encodeIfPresent(choices?.map(\.sent), forKey: .choices)
      try container.encodeIfPresent(optionId, forKey: .optionId)
    case .multipleChoice(let selectedOptionId):
      try container.encode("multipleChoice", forKey: .kind)
      try container.encode(selectedOptionId, forKey: .selectedOptionId)
    case .translation(let selectedOptionId):
      try container.encode("translation", forKey: .kind)
      try container.encode(selectedOptionId, forKey: .selectedOptionId)
    case .fillBlank(let userAnswers):
      try container.encode("fillBlank", forKey: .kind)
      try container.encode(userAnswers, forKey: .userAnswers)
    case .reading(let arrangedWords):
      try container.encode("reading", forKey: .kind)
      try container.encode(arrangedWords, forKey: .arrangedWords)
    case .reply(let arrangedWords):
      try container.encode("reply", forKey: .kind)
      try container.encode(arrangedWords, forKey: .arrangedWords)
    case .listening(let arrangedWords):
      try container.encode("listening", forKey: .kind)
      try container.encode(arrangedWords, forKey: .arrangedWords)
    case .matchColumns(let userPairs, let mistakes):
      try container.encode("matchColumns", forKey: .kind)
      try container.encode(userPairs, forKey: .userPairs)
      try container.encode(mistakes, forKey: .mistakes)
    case .unsupported:
      try container.encode("unsupported", forKey: .kind)
    }
  }
}
