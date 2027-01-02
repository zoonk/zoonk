import Foundation

/// Main's `BeatKey`: one thing a plan comes with.
enum PlanBeat: String, CaseIterable {
  case ask, certificate, duel, further, map, mock, order, place, plus, returns, situations, skip
  case doing = "do"
  case speak, start, words, yourWay

  /// Main's `BEATS`: what each kind of goal comes with, the most useful first, since a learner can
  /// leave at any of them.
  static func all(of kind: LearnerGoal.Kind) -> [PlanBeat] {
    switch kind {
    case .exam: [.order, .doing, .ask, .skip, .returns, .mock, .map, .duel, .plus, .place]
    case .explain: [.doing, .ask, .further, .plus]
    case .language:
      [.situations, .speak, .words, .yourWay, .ask, .skip, .certificate, .plus, .place]
    case .learn: [.start, .doing, .ask, .skip, .returns, .map, .duel, .certificate, .plus, .place]
    }
  }

  /// What the learner gets.
  var title: LocalizedStringResource {
    switch self {
    case .ask:
      LocalizedStringResource(
        "Ask for help in any lesson", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .certificate:
      LocalizedStringResource(
        "Earn a certificate", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .doing:
      LocalizedStringResource(
        "Learn by doing", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .duel:
      LocalizedStringResource(
        "Test yourself in a duel", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .further:
      LocalizedStringResource(
        "Learn more about it", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .map:
      LocalizedStringResource(
        "Get a mind map of each chapter", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .mock:
      LocalizedStringResource(
        "Take mock exams like the real one", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .order:
      LocalizedStringResource(
        "Start with what counts most", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .place:
      LocalizedStringResource(
        "Take a break anytime", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .plus:
      LocalizedStringResource(
        "One subscription instead of many", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .returns:
      LocalizedStringResource(
        "Practice what you get wrong", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .situations:
      LocalizedStringResource(
        "Learn what you’ll really say", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .skip:
      LocalizedStringResource(
        "Skip what you already know", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .speak:
      LocalizedStringResource(
        "Practice speaking out loud", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .start:
      LocalizedStringResource(
        "Know what to study next", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .words:
      LocalizedStringResource(
        "Remember the words you learn", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    case .yourWay:
      LocalizedStringResource(
        "Answer in your own words", table: "HowItWorks",
        comment: "A title on a screen that tells what a study plan comes with.")
    }
  }

  /// What that means, in a line or two.
  var text: LocalizedStringResource {
    switch self {
    case .ask:
      LocalizedStringResource(
        "Your buddy knows what you’re studying and can explain it another way or give you an example.",
        table: "HowItWorks",
        comment:
          "Under “Ask for help in any lesson”, on a screen that tells what a study plan comes with."
      )
    case .certificate:
      LocalizedStringResource(
        "Finish a level and get one to share with a link or add to LinkedIn.", table: "HowItWorks",
        comment:
          "Under “Earn a certificate”. A level is a language's, such as A1, or a course's, such as Beginner. “One” is a certificate."
      )
    case .doing:
      LocalizedStringResource(
        "Videos only show you. In our lessons, you move things, answer questions and try it yourself.",
        table: "HowItWorks",
        comment: "Under “Learn by doing”, on a screen that tells what a study plan comes with.")
    case .duel:
      LocalizedStringResource(
        "Along the way, the Trickster asks you about what you learned. Answer right to win.",
        table: "HowItWorks",
        comment:
          "Under “Test yourself in a duel”. The Trickster is the character the learner duels every few lessons."
      )
    case .further:
      LocalizedStringResource(
        "Liked this lesson? You can go on with a full course on the subject.", table: "HowItWorks",
        comment: "Under “Learn more about it”, on a screen that tells what a study plan comes with."
      )
    case .map:
      LocalizedStringResource(
        "When you finish a chapter, its main ideas are in one picture, ready to review.",
        table: "HowItWorks",
        comment:
          "Under “Get a mind map of each chapter”, on a screen that tells what a study plan comes with."
      )
    case .mock:
      LocalizedStringResource(
        "With a subscription, practice with your exam’s subjects and a timer. Then see what to study again.",
        table: "HowItWorks",
        comment: "Under “Take mock exams like the real one”. Only learners who subscribe have them."
      )
    case .order:
      LocalizedStringResource(
        "We read your exam’s official documents and put the subjects worth the most first.",
        table: "HowItWorks",
        comment:
          "Under “Start with what counts most”, on a screen that tells what a study plan comes with."
      )
    case .place:
      LocalizedStringResource(
        "Lessons have no due dates. Come back after a week and go on from the same place.",
        table: "HowItWorks",
        comment:
          "Under “Take a break anytime”, on a screen that tells what a study plan comes with.")
    case .plus:
      LocalizedStringResource(
        "Ours covers study plans, mock exams, languages, essays and an AI tutor, for all your goals.",
        table: "HowItWorks",
        comment:
          "Under “One subscription instead of many”, and a drawing of nine study apps beside ours. “Ours” is our subscription."
      )
    case .returns:
      LocalizedStringResource(
        "Questions you miss come back on another day, until you get them right.",
        table: "HowItWorks",
        comment:
          "Under “Practice what you get wrong”, on a screen that tells what a study plan comes with."
      )
    case .situations:
      LocalizedStringResource(
        "Your first lessons teach you to meet someone, order a drink and ask for directions.",
        table: "HowItWorks",
        comment:
          "Under “Learn what you’ll really say”, on a screen that tells what a study plan comes with."
      )
    case .skip:
      LocalizedStringResource(
        "Know a chapter already? Take a short test, and those lessons leave your plan.",
        table: "HowItWorks",
        comment:
          "Under “Skip what you already know”, on a screen that tells what a study plan comes with."
      )
    case .speak:
      LocalizedStringResource(
        "Have a conversation with a character, then see what to fix and how to say it better.",
        table: "HowItWorks",
        comment:
          "Under “Practice speaking out loud”, on a screen that tells what a study plan comes with."
      )
    case .start:
      LocalizedStringResource(
        "You don’t have to search for videos and websites. Your lessons are already in order.",
        table: "HowItWorks",
        comment:
          "Under “Know what to study next”, on a screen that tells what a study plan comes with.")
    case .words:
      LocalizedStringResource(
        "Each word comes back after 1 day, then 3, then 7, so you don’t forget it.",
        table: "HowItWorks",
        comment:
          "Under “Remember the words you learn”, on a screen that tells what a study plan comes with."
      )
    case .yourWay:
      LocalizedStringResource(
        "When you answer from memory, any sentence that means the same is right.",
        table: "HowItWorks",
        comment:
          "Under “Answer in your own words”, on a screen that tells what a study plan comes with.")
    }
  }
}
