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

  /// The line under a choice: the conversation line, then `end` (when the plan would end with it).
  func detail(callsRequirePlus: Bool, end: String?) -> String? {
    let line =
      self == .conversation ? Self.conversationLine(callsRequirePlus: callsRequirePlus) : nil
    let parts = [line, end].compactMap(\.self)
    return parts.isEmpty ? nil : parts.joinedFacts()
  }

  /// Main's `useFocusDates`: each choice's end shows only when the two differ, since the same month
  /// under both says nothing a learner can choose by.
  static func ends(_ forecasts: [String: PlanForecast]) -> [LanguageFocus: String] {
    let conversation = aimChoiceDetail(end: forecasts[LanguageFocus.conversation.rawValue])
    let balanced = aimChoiceDetail(end: forecasts[LanguageFocus.balanced.rawValue])

    guard let conversation, let balanced, conversation != balanced else {
      return [:]
    }

    return [.conversation: conversation, .balanced: balanced]
  }
}

/// Main's `LanguageFocusPicker` on phones: the two focuses, opened from a row's chevron. A pick
/// saves at once; one that didn't save keeps the choices open.
struct LanguageFocusChoicesSheet: View {
  let focus: LanguageFocus
  let callsRequirePlus: Bool
  /// False when it couldn't be saved.
  let pick: (LanguageFocus) async -> Bool

  @Environment(\.dismiss) private var dismiss
  @State private var picking: LanguageFocus?
  @State private var failed = false

  var body: some View {
    NavigationStack {
      ZoonkList {
        Section {
          ForEach(LanguageFocus.allCases, id: \.self) { choice in
            BusyButton(isBusy: picking == choice, isRow: true) {
              apply(choice)
            } label: {
              ChoiceRowLabel(isPicked: choice == focus) {
                ChoiceWords(
                  title: Text(choice.name),
                  detail: choice.detail(callsRequirePlus: callsRequirePlus, end: nil).map {
                    Text($0)
                  })
              }
            }
            .pickedRow(choice == focus)
            .accessibilityAddTraits(choice == focus ? .isSelected : [])
          }
        } footer: {
          SectionFooter {
            if failed {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn't save. Try again.", table: "Onboarding",
                  comment: "A change couldn't be saved"))
            }
          }
        }
        .disabled(picking != nil)
      }
      .navigationTitle(Text(LanguageFocus.title))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .presentationDetents([.medium, .large])
  }

  private func apply(_ choice: LanguageFocus) {
    guard choice != focus else {
      dismiss()
      return
    }

    picking = choice
    failed = false

    Task {
      let saved = await pick(choice)
      picking = nil

      if saved {
        dismiss()
      } else {
        failed = true
      }
    }
  }
}
