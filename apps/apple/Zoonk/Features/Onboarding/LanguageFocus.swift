import SwiftUI

/// What a language plan gives the most time to: speaking with people, or every skill alike.
enum LanguageFocus: String, Codable, CaseIterable, Sendable {
  case conversation
  case balanced

  /// Main's `useLanguageFocusWords().title`.
  static var title: String {
    String(
      localized: "What to practice most", table: "Plan",
      comment:
        "Titles the choice of what a language plan practices most: conversation, or every skill evenly."
    )
  }

  var name: String {
    switch self {
    case .balanced:
      String(
        localized: "Balanced", table: "Plan",
        comment:
          "A choice of what a language plan practices most: every skill (reading, listening, writing, speaking) evenly."
      )
    case .conversation:
      String(
        localized: "Conversation", table: "Plan",
        comment:
          "A choice of what a language plan practices most: speaking with people, with short calls and practice said out loud."
      )
    }
  }

  /// What leaning toward conversation brings this learner: calls come with a subscription, so a
  /// learner without one hears only what they get and that calls need one.
  static func conversationLine(callsRequirePlus: Bool) -> String {
    callsRequirePlus
      ? String(
        localized:
          "More speaking: practice you say out loud. A short call after each unit needs a subscription.",
        table: "Plan",
        comment:
          "Under \"Conversation\", for a learner without a subscription: what the choice gives them, and that the calls need a subscription."
      )
      : String(
        localized: "More speaking: a short call after each unit and practice you say out loud",
        table: "Plan",
        comment:
          "Under \"Conversation\": a short live call with a character after each unit, and practice sentences the learner says aloud."
      )
  }

  /// The line under a choice: what conversation gives.
  func detail(callsRequirePlus: Bool) -> String? {
    self == .conversation ? Self.conversationLine(callsRequirePlus: callsRequirePlus) : nil
  }
}

/// Main's `LanguageFocusPicker` on phones: the two focuses, opened from a row's chevron.
struct LanguageFocusChoicesSheet: View {
  let focus: LanguageFocus
  let callsRequirePlus: Bool
  /// False when it couldn't be saved.
  let pick: (LanguageFocus) async -> Bool

  var body: some View {
    ChoicesSheet(
      title: Text(LanguageFocus.title),
      choices: LanguageFocus.allCases.map { choice in
        .init(
          value: choice, title: Text(choice.name),
          detail: choice.detail(callsRequirePlus: callsRequirePlus).map { Text($0) })
      },
      current: focus, pick: pick)
  }
}
