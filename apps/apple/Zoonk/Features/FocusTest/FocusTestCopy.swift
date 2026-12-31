import SwiftUI

/// The Focus test's words that more than one screen says: its name with what it costs, what it is
/// and why, its line on the plan and a subject's state.
enum FocusTestCopy {
  static let name = LocalizedStringResource(
    "Focus test", table: "FocusTest", comment: "Title of an exam goal's Focus test")

  /// One subject leaves nothing to focus on: the test only finds what to skip.
  static func title(findsFocus: Bool) -> LocalizedStringResource {
    findsFocus
      ? LocalizedStringResource(
        "Find what to study most", table: "FocusTest",
        comment: "What the Focus test does, for an exam with more than one subject")
      : LocalizedStringResource("Already know some of this?", table: "FocusTest")
  }

  /// What the test is and why, wherever it's offered.
  static func offerLine(findsFocus: Bool) -> LocalizedStringResource {
    findsFocus
      ? LocalizedStringResource(
        "A test shows what you already know, so more of your time goes to what you need most.",
        table: "FocusTest")
      : LocalizedStringResource(
        "This test shows what you already know, so your plan can skip it.", table: "FocusTest",
        comment: "What the Focus test is and why, for an exam with one subject")
  }

  static func name(of length: FocusTest.Length) -> LocalizedStringResource {
    switch length {
    case .quick:
      LocalizedStringResource(
        "Quick test", table: "FocusTest",
        comment: "The shorter of the Focus test's two lengths, on the card that offers it.")
    case .wholeCourse:
      LocalizedStringResource(
        "Full test", table: "FocusTest",
        comment: "The longer of the Focus test's two lengths, on the card or row that offers it.")
    }
  }

  static let fullLine = LocalizedStringResource(
    "Also finds lessons you can skip", table: "FocusTest",
    comment:
      "What the Focus test's longer length does that the quick one doesn't: a line on its card, under its name."
  )

  /// One of the two lengths: the minutes say its size, and the full one's line what it adds.
  static func choiceCard(_ offer: FocusTest.Offer) -> TestOfferCard {
    TestOfferCard(
      id: offer.length.row, label: String(localized: name(of: offer.length)),
      line: offer.length == .wholeCourse ? String(localized: fullLine) : nil,
      minutes: offer.minutes)
  }

  static let start = LocalizedStringResource("Start the test", table: "FocusTest")

  /// The test's actions, from its own table wherever they show, Learn included, so each language
  /// words them one way.
  static let continueLabel = LocalizedStringResource(
    "Continue", table: "FocusTest", comment: "Goes on from a Focus test screen")
  static let notNow = LocalizedStringResource(
    "Not now", table: "FocusTest",
    comment: "Leaves the Focus test, its suggestion or the focus it proposes for now")
  static let changePlan = LocalizedStringResource(
    "Change my plan", table: "FocusTest",
    comment: "Applies the focus the Focus test proposes to the plan")

  static let seeResult = LocalizedStringResource(
    "See my result", table: "FocusTest",
    comment:
      "Button that ends the Focus test with the answers given so far and shows its result.")

  /// Main's row end: the next question of a sitting under way, or that its result opens.
  static func rowEnd(_ summary: FocusTestSummary) -> String? {
    switch summary.state {
    case .notStarted:
      nil
    case .sitting:
      summary.sitting.flatMap { sitting in
        sitting.answered < sitting.questions
          ? TestCopy.question(sitting.answered + 1, of: sitting.questions) : nil
      }
    case .checked:
      TestCopy.result
    }
  }

  static func planLine(_ summary: FocusTestSummary) -> [String] {
    switch summary.state {
    case .notStarted:
      return [String(localized: title(findsFocus: summary.suggestsFocus))]
    case .sitting where summary.offer != nil:
      let inProgress = String(
        localized: "In progress", table: "FocusTest",
        comment: "The Focus test's line on the plan while a sitting is open")

      // A question is named only while there's one to ask.
      guard let sitting = summary.sitting, sitting.answered < sitting.questions else {
        return [inProgress]
      }
      return [inProgress, TestCopy.question(sitting.answered + 1, of: sitting.questions)]
    case .sitting, .checked:
      return [
        String(
          localized: "See your result", table: "FocusTest",
          comment: "The Focus test's line on the plan once it's taken: opens its result")
      ]
    }
  }

  /// How a subject's answers went, in the result's list of every subject; nothing for one with no
  /// answers.
  static func state(of subject: FocusTest.Subject) -> String? {
    switch subject.state {
    case .answered where subject.asked == subject.dontKnow:
      String(
        localized: "Not known yet", table: "FocusTest",
        comment: "A subject whose Focus test answers were all \"I don't know yet\"")
    case .answered:
      String(
        localized: "\(subject.right) of \(subject.asked - subject.dontKnow) right",
        table: "FocusTest",
        locale: .appLanguage,
        comment:
          "How many of a subject's chosen Focus test answers were right; \"I don't know yet\" isn't counted"
      )
    case .notAsked:
      nil
    case .notChecked:
      switch subject.part {
      case .written:
        String(
          localized: "Writing: not in this test", table: "FocusTest",
          comment:
            "A written part of the exam, such as the essay, that the Focus test can't ask about")
      case .listening:
        String(
          localized: "Listening: not in this test", table: "FocusTest",
          comment: "A listening part of the exam that the Focus test can't ask about")
      case .speaking:
        String(
          localized: "Speaking: not in this test", table: "FocusTest",
          comment: "A speaking part of the exam that the Focus test can't ask about")
      case .practical, nil:
        String(
          localized: "Practical part: not in this test", table: "FocusTest",
          comment: "A practical part of the exam that the Focus test can't ask about")
      }
    }
  }
}

extension FocusTest.Length {
  /// How the test events name it.
  var row: AnalyticsEvent.TestRow {
    switch self {
    case .quick: .quick
    case .wholeCourse: .wholeCourse
    }
  }
}
