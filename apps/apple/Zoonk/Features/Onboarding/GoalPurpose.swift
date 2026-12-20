import SwiftUI

/// Main's `GoalPurpose`: what a learn goal is for. The first five set how deep and wide it goes; an
/// occasion (an interview, a competition, teaching others) keeps the goal on what it asks.
enum GoalPurpose: String, CaseIterable, Sendable {
  case overview
  case deep
  case work
  case careerChange
  case refresh
  case interview
  case competition
  case teaching

  /// Main's `PurposePicker` title.
  static var question: Text {
    Text(
      "What do you want from it?", tableName: "Onboarding",
      comment: "Asks what the learner hopes to get out of learning this subject.")
  }

  var label: String {
    switch self {
    case .overview:
      String(localized: "Get an overview", table: "Onboarding", comment: "Purpose choice")
    case .deep:
      String(localized: "Understand it well", table: "Onboarding", comment: "Purpose choice")
    case .work:
      String(localized: "Use it at work", table: "Onboarding", comment: "Purpose choice")
    case .careerChange:
      String(localized: "Change careers", table: "Onboarding", comment: "Purpose choice")
    case .refresh:
      String(localized: "Refresh what I studied", table: "Onboarding", comment: "Purpose choice")
    case .interview:
      String(localized: "Prepare for an interview", table: "Onboarding", comment: "Purpose choice")
    case .competition:
      String(localized: "Enter a competition", table: "Onboarding", comment: "Purpose choice")
    case .teaching:
      String(localized: "Teach others", table: "Onboarding", comment: "Purpose choice")
    }
  }

  var detail: Text? {
    switch self {
    case .overview:
      Text("I want a quick look at the big ideas", tableName: "Onboarding")
    case .deep:
      Text("I want to go deeper, one level at a time", tableName: "Onboarding")
    case .careerChange:
      Text(
        "I want to learn what I need for a new role and build a portfolio", tableName: "Onboarding")
    case .refresh:
      Text("I want to get back to the level I had", tableName: "Onboarding")
    case .work, .interview, .competition, .teaching:
      nil
    }
  }
}

/// Main's `PurposePicker` on phones, from the card's For row.
struct PurposeChoicesSheet: View {
  let purpose: GoalPurpose?
  /// False when it couldn't be saved.
  let pick: (GoalPurpose) async -> Bool

  var body: some View {
    ChoicesSheet(
      title: GoalPurpose.question,
      choices: GoalPurpose.allCases.map {
        .init(value: $0, title: Text($0.label), detail: $0.detail)
      },
      current: purpose, pick: pick)
  }
}
