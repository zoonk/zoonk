import Foundation

/// Main's `Beat`: one moment of studying, how it usually goes, how it goes here, and the press that
/// turns one into the other.
enum PlanBeat: String, CaseIterable {
  case doing = "do"
  case order, place, returns, situations, speak, start, words

  /// Main's `BEATS`: what each kind of goal's plan does that the usual way doesn't, in the order a
  /// learner meets it.
  static func all(of kind: LearnerGoal.Kind) -> [PlanBeat] {
    switch kind {
    case .exam: [.order, .doing, .returns, .place]
    case .explain: [.doing, .returns]
    case .language: [.situations, .speak, .words, .place]
    case .learn: [.start, .doing, .returns, .place]
    }
  }

  var usual: LocalizedStringResource {
    switch self {
    case .doing:
      LocalizedStringResource(
        "In a video, you watch.", table: "HowItWorks",
        comment:
          "How studying with video lessons goes. “Here, you do.” answers it, in the same rhythm.")
    case .order:
      LocalizedStringResource(
        "There’s too much to study.", table: "HowItWorks",
        comment:
          "What a candidate feels looking at everything their exam covers. “Start with what counts most.” answers it."
      )
    case .place:
      LocalizedStringResource(
        "Away for a week?", table: "HowItWorks",
        comment:
          "A learner who didn't study for a week. Warm, never a reproach. “Nothing piled up.” answers it."
      )
    case .returns:
      LocalizedStringResource(
        "You miss one and move on.", table: "HowItWorks",
        comment:
          "What usually happens to a question answered wrong: the learner sees the answer and goes to the next one. “Here, it comes back.” answers it."
      )
    case .situations:
      LocalizedStringResource(
        "Some courses start with a word list.", table: "HowItWorks",
        comment:
          "How a language course can begin: a list of words to memorize. “Yours starts with a conversation.” answers it."
      )
    case .speak:
      LocalizedStringResource(
        "Don’t count the days.", table: "HowItWorks",
        comment:
          "Over a drawing of an app's wall of 300 checked days in a row. “Count the conversations.” answers it, in the same rhythm."
      )
    case .start:
      LocalizedStringResource(
        "Ten tabs open?", table: "HowItWorks",
        comment:
          "Somebody starting to learn a subject on their own, with many pages and videos open and no idea which to begin with. “Start here.” answers it."
      )
    case .words:
      LocalizedStringResource(
        "Ten words today, gone by Friday?", table: "HowItWorks",
        comment:
          "How words learned from a list are forgotten within days. “Here, they come back.” answers it."
      )
    }
  }

  var here: LocalizedStringResource {
    switch self {
    case .doing:
      LocalizedStringResource(
        "Here, you do.", table: "HowItWorks",
        comment:
          "Follows “In a video, you watch.” and answers it, in the same rhythm: in Zoonk's lessons the learner does things."
      )
    case .order:
      LocalizedStringResource(
        "Start with what counts most.", table: "HowItWorks",
        comment:
          "Follows “There’s too much to study.” and answers it: a plan starts with what gives the most points on the exam."
      )
    case .place:
      LocalizedStringResource(
        "Nothing piled up.", table: "HowItWorks",
        comment:
          "Follows “Away for a week?” and answers it, warmly: no lesson became late, and the learner goes on from the one they were on."
      )
    case .returns:
      LocalizedStringResource(
        "Here, it comes back.", table: "HowItWorks",
        comment:
          "Follows “You miss one and move on.” and answers it: in Zoonk a missed question comes back on other days until it's answered right."
      )
    case .situations:
      LocalizedStringResource(
        "Yours starts with a conversation.", table: "HowItWorks",
        comment:
          "Follows “Some courses start with a word list.” and answers it: the first lessons teach meeting someone, then ordering a drink."
      )
    case .speak:
      LocalizedStringResource(
        "Count the conversations.", table: "HowItWorks",
        comment:
          "Follows “Don’t count the days.” and answers it, in the same rhythm: what matters is talking, out loud, with a character."
      )
    case .start:
      LocalizedStringResource(
        "Start here.", table: "HowItWorks",
        comment: "Follows “Ten tabs open?” and answers it: the first lesson of the learner's plan.")
    case .words:
      LocalizedStringResource(
        "Here, they come back.", table: "HowItWorks",
        comment:
          "Follows “Ten words today, gone by Friday?” and answers it: in Zoonk each word returns on later days, before the learner forgets it."
      )
    }
  }

  var action: LocalizedStringResource {
    switch self {
    case .doing:
      LocalizedStringResource(
        "See how", table: "HowItWorks",
        comment:
          "A button under a drawing of a video lesson: shows a drawing of a lesson where the learner moves things. It only shows, so never “Try it”."
      )
    case .order:
      LocalizedStringResource(
        "Sort it", table: "HowItWorks",
        comment:
          "A button under a drawing of an exam's long list of subjects: sorts them by how much each is worth. A verb."
      )
    case .place:
      LocalizedStringResource(
        "I’m back", table: "HowItWorks",
        comment:
          "A button under a drawing of a week nobody studied, with the learner's buddy asleep: what the learner says as they return, which wakes it. Warm and short, and never the word for going back a screen."
      )
    case .returns:
      LocalizedStringResource(
        "Days later", table: "HowItWorks",
        comment:
          "A button under a drawing of a question answered wrong: moves time on to the day it comes back. No exact number of days. A verb, where a short one says it in your language."
      )
    case .situations:
      LocalizedStringResource(
        "See yours", table: "HowItWorks",
        comment:
          "A button under a drawing of the word list a language course can start with: shows what the learner's own course starts with. “Yours starts with a conversation.” follows it."
      )
    case .speak:
      LocalizedStringResource(
        "See how", table: "HowItWorks",
        comment:
          "A button under a drawing of an app's wall of checked days: shows a drawing of a conversation."
      )
    case .start:
      LocalizedStringResource(
        "Close them", table: "HowItWorks",
        comment:
          "A button under a drawing of many open browser tabs: closes them, which leaves the one lesson to start with. A verb."
      )
    case .words:
      LocalizedStringResource(
        "Days later", table: "HowItWorks",
        comment:
          "A button under a drawing of words fading from a list: moves time on to the days each word returns. No exact number of days. A verb, where a short one says it in your language."
      )
    }
  }
}
