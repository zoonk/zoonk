import Foundation

enum WritingAvailability: OmittableAPIContent, Hashable, Sendable {
  case available
  case `continue`
  case tomorrow(returnsOn: String)
  /// The question depends on an exam choice the learner hasn't made, named as the notice names it.
  case needsChoice(choiceGroups: [String])

  private enum CodingKeys: String, CodingKey { case choiceGroups, returnsOn, status }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .status) {
    case "continue": self = .continue
    case "tomorrow":
      self = .tomorrow(returnsOn: try container.decode(String.self, forKey: .returnsOn))
    case "needsChoice":
      self = .needsChoice(choiceGroups: try container.decode([String].self, forKey: .choiceGroups))
    default: self = .available
    }
  }

  var returnsOn: String? {
    if case .tomorrow(let day) = self { day } else { nil }
  }

  var choiceGroups: [String]? {
    if case .needsChoice(let groups) = self { groups } else { nil }
  }
}
