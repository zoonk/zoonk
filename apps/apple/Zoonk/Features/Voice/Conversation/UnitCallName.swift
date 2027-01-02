import Foundation

/// Main's `useUnitCallName`: a unit's call, named on the Plan, on Learn and on its button by who
/// the learner calls, with the situation beside it once both are written; until then, by its kind,
/// as Learn names it.
struct UnitCallName: Equatable {
  let title: String
  let situation: String?

  init(characterName: String?, scenarioTitle: String?) {
    if let characterName {
      title = String(
        localized: "Call \(characterName)", table: "Voice",
        comment: "[practice-call] Starts a live practice call with the lesson's character.")
      situation = scenarioTitle
    } else {
      title = LearnKind.conversation.name
      situation = nil
    }
  }
}
