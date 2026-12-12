import SwiftUI

/// A language goal's aim: the CEFR level its course goes up to, and the aims above the learner's
/// level to change it to with `setAim`. The question's reasons come with it where onboarding asks.
struct LanguageAimView: Codable, Equatable, Sendable {
  struct Choice: Codable, Equatable, Sendable {
    let aim: String
  }

  struct Reason: Codable, Equatable, Sendable {
    /// Nil for a certificate, whose exam decides.
    let aim: String?
    let reason: String
  }

  let aim: String?
  /// The aim as the rest of the plan names it, half bands included ("B1+").
  let label: String?
  /// The goal's language, which names the aim's title.
  let targetLanguage: String?
  let choices: [Choice]
  var reasons: [Reason]?

  /// Main's `useAimWords().title`: "English level to reach", so it isn't read as the game's level.
  var title: String {
    aimTitle(language: targetLanguage)
  }

  /// The picked choice says the aim as the plan does ("B1+"), the others their own level.
  func name(of choice: String) -> String {
    choice == aim ? label ?? choice : choice
  }
}

/// Main's `useAimWords`: what each aim lets the learner do.
func aimLabel(_ aim: String) -> String? {
  switch aim.hasSuffix("+") ? String(aim.dropLast()) : aim {
  case "A2":
    String(localized: "Get by on trips", table: "Onboarding", comment: "What the A2 level aims for")
  case "B1":
    String(
      localized: "Everyday conversations", table: "Onboarding",
      comment: "What the B1 level aims for")
  case "B2":
    String(
      localized: "Work or study in it", table: "Onboarding", comment: "What the B2 level aims for")
  case "C1":
    String(
      localized: "Speak it fluently", table: "Onboarding", comment: "What the C1 level aims for")
  default:
    nil
  }
}

/// Main's `useReasonCopy` titles: a language goal's reason key as the learner reads it.
func languageReasonLabel(_ reason: String) -> String? {
  switch reason {
  case "travel":
    String(
      localized: "Travel", table: "Onboarding", comment: "A reason to learn a language: to travel")
  case "talk":
    String(
      localized: "Talk with people", table: "Onboarding", comment: "A reason to learn a language")
  case "work":
    String(
      localized: "Work or study in it", table: "Onboarding",
      comment: "A reason to learn a language")
  case "fluent":
    String(
      localized: "Speak it fluently", table: "Onboarding", comment: "A reason to learn a language")
  case "certificate":
    String(
      localized: "Pass a certificate", table: "Onboarding", comment: "A reason to learn a language")
  case "other":
    String(localized: "Something else", table: "Onboarding", comment: "Purpose choice")
  default:
    nil
  }
}

/// "English level to reach": a language aim's title, named with its language.
func aimTitle(language: String?) -> String {
  guard let language, !language.isEmpty else {
    return String(localized: "How far do you want to go?", table: "Onboarding")
  }
  return String(
    localized: "\(Locale.current.languageName(language)) level to reach", table: "Onboarding",
    comment:
      "Titles the language level a learner picks to reach, like \"B2\". {language} is a language name as in a sentence, like \"English\"."
  )
}

extension Text {
  /// "B1 · Everyday conversations", the level in Geist Mono at `style`'s size, as main's
  /// `font-mono`.
  init(aimName aim: String, style: TypeStyle, legibility: LegibilityWeight?) {
    let level = Text(verbatim: aim).font(style.monospaced().runFont(legibility: legibility))

    if let label = aimLabel(aim) {
      self = Text("\(level)\u{00A0}· \(label)")
    } else {
      self = level
    }
  }
}

/// Main's `AimPicker` on phones: "How far do you want to go?", each aim to pick. Picking applies
/// it; a change that didn't save keeps the choices open.
struct AimChoicesSheet: View {
  let languageAim: LanguageAimView
  /// False when it couldn't be saved.
  let pick: (String) async -> Bool

  @Environment(\.dismiss) private var dismiss
  @Environment(\.legibilityWeight) private var legibility
  @State private var picking: String?
  @State private var request = VisitRequest<Bool>()

  var body: some View {
    NavigationStack {
      ZoonkList {
        Section {
          ForEach(languageAim.choices, id: \.aim) { choice in
            BusyButton(isBusy: picking == choice.aim, isRow: true) {
              apply(choice.aim)
            } label: {
              ChoiceRowLabel(isPicked: choice.aim == languageAim.aim) {
                ChoiceWords(
                  title: Text(
                    aimName: languageAim.name(of: choice.aim), style: ChoiceWords.titleStyle,
                    legibility: legibility),
                  detail: nil)
              }
            }
            .pickedRow(choice.aim == languageAim.aim)
            .accessibilityAddTraits(choice.aim == languageAim.aim ? .isSelected : [])
          }
        } footer: {
          SectionFooter {
            if request.outcome == false {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn't save. Try again.", table: "Onboarding",
                  comment: "A change couldn't be saved"))
            }
          }
        }
        .disabled(picking != nil)
      }
      .navigationTitle(
        Text(
          "How far do you want to go?", tableName: "Onboarding",
          comment: "Title of the choices of a language course's aim")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .onDisappear { request.leave() }
  }

  private func apply(_ aim: String) {
    guard aim != languageAim.aim else {
      dismiss()
      return
    }

    picking = aim
    request.run {
      await pick(aim)
    } then: { saved in
      picking = nil
      if saved == true { dismiss() }
    }
  }
}
