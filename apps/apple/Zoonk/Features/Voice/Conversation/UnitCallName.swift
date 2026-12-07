import Foundation

/// Main's `useUnitCallName`: a unit's call, named on the Plan, on Today and on its button by who
/// the learner calls, with the situation beside it once both are written; until then, by what it
/// is.
struct UnitCallName: Equatable {
  let title: String
  let situation: String?

  init(characterName: String?, scenarioTitle: String?) {
    if let characterName {
      title = String(
        localized: "Call \(characterName)", table: "Voice",
        comment: "Starts a live call with the character")
      situation = scenarioTitle
    } else {
      title = String(localized: "Practice call", table: "Voice", comment: "A practice call's title")
      situation = nil
    }
  }
}
