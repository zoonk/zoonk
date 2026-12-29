import Foundation

/// Main's `useChapterWords`: the chapters are named by the rows under these words
/// (`MovedChapters`), never in them.
enum PlanChapterWords {
  static func question(_ operation: PlanChangeOperation) -> String? {
    if operation.kind == "addEasyRound" {
      return String(
        localized: "An easier round first?", table: "Plan",
        comment:
          "Asks a learner who found lessons too hard whether to go over what they already met, only recognizing and repeating, before anything new."
      )
    }

    switch destination(operation) {
    case "easier":
      return String(
        localized: "Easier chapters first?", table: "Plan",
        comment:
          "Over the chapters from before where the learner started that a plan change brings back and puts first, for a learner who found lessons too hard"
      )
    case "next":
      return String(
        localized: "Change what comes next?", table: "Plan",
        comment: "Over a list of the chapters a plan change puts first and the ones that wait")
    case "later":
      return String(
        localized: "Leave this for later?", table: "Plan",
        comment: "Over the chapters a plan change moves to later in the course")
    case "out":
      return String(
        localized: "Take this out of your plan?", table: "Plan",
        comment: "Over the chapters a plan change takes out of the learner's plan")
    default:
      return nil
    }
  }

  static func statement(_ operation: PlanChangeOperation) -> String? {
    if operation.kind == "addEasyRound" {
      return String(
        localized: "An easier round comes first.", table: "Plan",
        comment:
          "After a learner asked for easier lessons: a round over what they already met now comes before anything new."
      )
    }

    switch destination(operation) {
    case "easier":
      return String(
        localized: "Easier chapters come first now.", table: "Plan",
        comment:
          "Over the chapters from before where the learner started that a plan change brought back and put first, for a learner who found lessons too hard"
      )
    case "next":
      return String(
        localized: "What comes next has changed.", table: "Plan",
        comment: "Over a list of the chapters a plan change put first and the ones that wait")
    case "later":
      return String(
        localized: "This comes later now.", table: "Plan",
        comment: "Over the chapters a plan change moved to later in the course")
    case "out":
      return String(
        localized: "This is out of your plan.", table: "Plan",
        comment: "Over the chapters a plan change took out of the learner's plan")
    default:
      return nil
    }
  }

  /// Where the chapters go when all of them go one way, or that they're easier ones; what comes
  /// next leads any other mix.
  private static func destination(_ operation: PlanChangeOperation) -> String? {
    guard operation.kind == "moveChapters" else { return nil }
    if operation.easier == true { return "easier" }

    let destinations = Set((operation.moves ?? []).map(\.to))
    if destinations.contains("next") { return "next" }
    return destinations.count == 1 ? destinations.first : nil
  }
}
