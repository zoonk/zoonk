import SwiftUI

/// Sending opens the start flow, which reads the words right away: the tap is what starts it. A
/// visitor becomes a guest when they send.
struct GoalStartEntry: View {
  enum Part {
    /// The box, its material, "Build my plan" and the examples.
    case whole
    /// All but the examples, which face it on a spread.
    case form
    case examples
    /// The catalog's box: only the words and "Build my plan", since the courses below are its
    /// examples.
    case box
  }

  var part = Part.whole
  var showsFreeNote = false
  /// Kept by the screen, so folding or unfolding iPhone Duo keeps what the learner typed.
  @Binding var goal: SentGoal
  /// The screen's, which leaves it as its visit ends; the box offers material only with it.
  var materialDraft: Binding<MaterialDraft>?
  var example: LocalizedStringResource?

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    if part == .examples {
      GoalExamplesSection { words in
        goal.words = words
        send(words)
      }
    } else {
      GoalEntrySections(
        words: $goal.words, isSection: part != .box, showsExamples: part == .whole,
        showsFreeNote: showsFreeNote,
        canSubmitEmpty: !goal.material.isEmpty && goal.intent != nil,
        materialDraft: part != .box ? materialDraft : nil,
        example: example,
        onSubmit: send,
        attach: {
          if part != .box, let materialDraft {
            GoalMaterialButton(material: $goal.material, draft: materialDraft)
          }
        },
        attached: {
          if part != .box {
            GoalMaterialChips(material: $goal.material)
          }
        },
        attachment: {
          if part != .box, let materialDraft {
            GoalMaterialSections(
              material: $goal.material, intent: $goal.intent, draft: materialDraft)
          }
        })
    }
  }

  private func send(_ words: String) {
    router.startGoal(
      SentGoal(words: words, material: goal.material, intent: goal.intent), onboarding: onboarding)
  }
}

extension AppRouter {
  /// Opens the start flow already reading the goal, with its wait and then what it understood: the
  /// tap that sent it is what starts it.
  func startGoal(_ goal: SentGoal, onboarding: OnboardingStore) {
    onboarding.send(goal)
    open(.startGoal())
  }
}

struct SentGoal {
  static let promptLimit = 2000

  var words: String
  var material: [AttachedSource] = []
  var intent: MaterialIntent?

  /// "Ask questions" starts no goal, so only the other choices go with the material.
  var sentMaterial: SentMaterial {
    guard !material.isEmpty else {
      return SentMaterial()
    }

    let intent: SentMaterial.Intent? =
      switch self.intent {
      case .exam: .exam
      case .understand: .understand
      case .questions, nil: nil
      }

    return SentMaterial(sourceIDs: material.map(\.id), intent: intent)
  }

  var start: GoalStart {
    let withMaterial = material.isEmpty ? nil : intent

    if withMaterial == .questions {
      return .questions
    }

    return .goal(words.isEmpty ? materialGoal(exam: withMaterial == .exam) : words)
  }

  private func materialGoal(exam: Bool) -> String {
    let titles = material.map { source in
      source.title.flatMap { $0.isEmpty ? nil : $0 }
        ?? String(
          localized: "my notes", table: "Onboarding",
          comment: "Pasted material without a title, inside a goal")
    }
    .joined(separator: ", ")

    return exam
      ? String(
        localized: "Prepare for an exam on my material: \(titles)", table: "Onboarding",
        comment: "A goal for an exam on the learner's material: its titles")
      : String(
        localized: "Understand my material: \(titles)", table: "Onboarding",
        comment: "A goal to understand the learner's material: its titles")
  }
}

extension SentGoal {
  /// The draft keeps the material it was sent with, so editing it brings that back, even on a
  /// draft opened again later.
  init(draft: OnboardingDraft) {
    let intent: MaterialIntent? =
      switch draft.materialIntent {
      case .unrecognized: nil
      case .exam: .exam
      case .understand: .understand
      case nil: nil
      }

    self.init(
      words: draft.prompt,
      material: draft.sources.map {
        AttachedSource(id: $0.id, title: $0.title, readStatus: $0.readStatus)
      },
      intent: intent)
  }
}

/// What a goal is sent with; the draft keeps it, and gives it to the goal "Looks right" makes.
struct SentMaterial: Equatable, Sendable {
  typealias Intent = Components.Schemas.GoalUnderstandingInput.MaterialIntentPayload

  var sourceIDs: [String]?
  var intent: Intent?
}

enum GoalStart: Equatable {
  case questions
  case goal(String)
}

enum GoalEntrySubmission {
  static func isEnabled(words: String, canSubmitEmpty: Bool) -> Bool {
    !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || canSubmitEmpty
  }
}

struct GoalEntrySections<Attach: View, Attached: View, Attachment: View>: View {
  @Binding var words: String
  var isSection = false
  var showsExamples = true
  var showsFreeNote = false
  var error: GoalError?
  /// With material and what to do with it, the box may stay empty.
  var canSubmitEmpty = false
  /// The screen's material being added: sending while a file is still being added waits for it,
  /// so the goal goes with it.
  var materialDraft: Binding<MaterialDraft>?
  var example: LocalizedStringResource?
  let onSubmit: (String) -> Void
  /// Main's paperclip, at the box's leading edge across from "Build my plan".
  @ViewBuilder var attach: () -> Attach
  /// What the paperclip added, under the box in its section, so they sit as close as main's.
  @ViewBuilder var attached: () -> Attached
  /// What goes with the added material, after the box's section.
  @ViewBuilder var attachment: () -> Attachment

  @FocusState private var isFocused: Bool

  var body: some View {
    Section {
      VStack(spacing: 8) {
        // Tops rather than first baselines: a vertical `TextField` reports its baseline above its
        // first line, which dropped the hint under "I want to". Both are the lead role, so their
        // first lines still share a baseline.
        AccessibilityStack(alignment: .top, spacing: 8) {
          Text(
            "I want to", tableName: "Onboarding",
            comment: "The goal box's label, before the learner's words"
          )
          .typeStyle(.lead.weight(.medium))
          .foregroundStyle(Color(.foreground))
          .accessibilityHidden(true)
          .onTapGesture { isFocused = true }

          MultilineTextField(
            text: $words, limit: SentGoal.promptLimit,
            prompt: Text(example ?? placeholder),
            label: Text(
              "I want to", tableName: "Onboarding",
              comment: "The goal box's label, before the learner's words"),
            onSubmit: submit
          )
          .typeStyle(.lead)
          .lineLimit(1...6)
          .focused($isFocused)
          .submitLabel(.go)
        }

        HStack(alignment: .bottom, spacing: 4) {
          attach()

          Spacer(minLength: 0)

          BusyButton(isBusy: isHolding, action: submit) {
            Text(
              "Build my plan", tableName: "Onboarding",
              comment: "Sends the typed goal to start building a plan")
          }
          .buttonStyle(.mainAction)
          .controlSize(.large)
          .disabled(!GoalEntrySubmission.isEnabled(words: words, canSubmitEmpty: canSubmitEmpty))
        }
      }
      .padding(12)
      .inputPanel(isFocused: isFocused)
      .layoutBlock(.card)
      .keepsOffFold()
      .onChange(of: materialDraft?.wrappedValue.isAdding ?? false) { _, isAdding in
        if !isAdding {
          sendHeld()
        }
      }
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)

      attached()
    } header: {
      if isSection {
        SectionTitle(
          Text(
            "Start a goal", tableName: "Onboarding",
            comment: "Title of the section where a learner types a new goal"))
      }
    } footer: {
      if showsFreeNote {
        SectionFooter {
          Text(
            "Start free, no account needed.", tableName: "Onboarding",
            comment: "Under onboarding's steps for a visitor or a guest")
        }
      }
    }

    attachment()

    if let error {
      GoalErrorSection(error: error)
    }

    if showsExamples {
      GoalExamplesSection { example in
        words = example
        onSubmit(example)
      }
    }
  }

  private func submit() {
    let goal = words.trimmingCharacters(in: .whitespacesAndNewlines)

    guard GoalEntrySubmission.isEnabled(words: goal, canSubmitEmpty: canSubmitEmpty) else { return }

    isFocused = false

    if let materialDraft, materialDraft.wrappedValue.isAdding {
      materialDraft.wrappedValue.heldWords = goal
    } else {
      onSubmit(goal)
    }
  }

  private var isHolding: Bool {
    materialDraft?.wrappedValue.heldWords != nil
  }

  /// Once the file is added, the held words go with it; if adding it failed, its failure shows and
  /// nothing is sent.
  private func sendHeld() {
    guard let materialDraft, let held = materialDraft.wrappedValue.heldWords else {
      return
    }

    materialDraft.wrappedValue.heldWords = nil

    if materialDraft.wrappedValue.error == nil {
      onSubmit(held)
    }
  }

  private var placeholder: LocalizedStringResource {
    let language = LocalExample.language

    return switch LocalExample.exam {
    case .abitur:
      LocalizedStringResource(
        "pass the Abitur, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .bac:
      LocalizedStringResource(
        "pass the bac, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .enem:
      LocalizedStringResource(
        "pass the ENEM, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .exani:
      LocalizedStringResource(
        "pass the EXANI-II, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .kyotsu:
      LocalizedStringResource(
        "do well on the Common Test, speak \(language)…", table: "Onboarding",
        comment:
          "Example goal in the empty goal box: Japan's Common Test for University Admissions, 共通テスト; the language is one the learner could speak"
      )
    case .matura:
      LocalizedStringResource(
        "pass the matura, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .maturita:
      LocalizedStringResource(
        "pass the maturità, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .sat:
      LocalizedStringResource(
        "pass the SAT, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    case .suneung:
      LocalizedStringResource(
        "do well on the CSAT, speak \(language)…", table: "Onboarding",
        comment:
          "Example goal in the empty goal box: South Korea's college entrance exam, 수능; the language is one the learner could speak"
      )
    case .yks:
      LocalizedStringResource(
        "do well on the YKS, speak \(language)…", table: "Onboarding",
        comment: "Example goal in the empty goal box; the language is one the learner could speak")
    }
  }
}

/// Main's `GoalExamples`: a plan's example marked with a map, a quick explanation's with a bolt
/// and its minutes at the row's end.
struct GoalExamplesSection: View {
  let onPick: (String) -> Void

  var body: some View {
    Section {
      ForEach(examples, id: \.label.key) { example in
        Button {
          onPick(String(localized: example.label))
        } label: {
          ListRow(Text(example.label)) {
            if example.isExplanation {
              Image(systemName: "bolt").foregroundStyle(Color.energy)
            } else {
              Image(systemName: "map").foregroundStyle(.mutedForeground)
            }
          } trailing: {
            if example.isExplanation {
              Text(verbatim: studyDuration(minutes: 5))
                .accessibilityLabel(
                  Text(
                    "Quick explanation, \(studyDuration(minutes: 5))", tableName: "Onboarding",
                    comment: "Spoken for an example question's length: a short explanation"))
            }
          }
          .disclosureChevron()
        }
      }
    } header: {
      SectionTitle(
        Text(
          "Examples", tableName: "Onboarding",
          comment: "Title of example goals that start onboarding in one tap"))
    }
  }

  private var examples: [(label: LocalizedStringResource, isExplanation: Bool)] {
    let exam: LocalizedStringResource =
      switch LocalExample.exam {
      case .abitur:
        LocalizedStringResource("Pass the Abitur", table: "Onboarding", comment: "An example goal")
      case .bac:
        LocalizedStringResource("Pass the bac", table: "Onboarding", comment: "An example goal")
      case .enem:
        LocalizedStringResource("Pass the ENEM", table: "Onboarding", comment: "An example goal")
      case .exani:
        LocalizedStringResource(
          "Pass the EXANI-II", table: "Onboarding", comment: "An example goal")
      case .kyotsu:
        LocalizedStringResource(
          "Do well on the Common Test", table: "Onboarding",
          comment: "An example goal: Japan's Common Test for University Admissions, 共通テスト")
      case .matura:
        LocalizedStringResource("Pass the matura", table: "Onboarding", comment: "An example goal")
      case .maturita:
        LocalizedStringResource(
          "Pass the maturità", table: "Onboarding", comment: "An example goal")
      case .sat:
        LocalizedStringResource(
          "Pass the SAT", table: "Onboarding", comment: "[sat-goal] An example goal")
      case .suneung:
        LocalizedStringResource(
          "Do well on the CSAT", table: "Onboarding",
          comment: "An example goal: South Korea's college entrance exam, 수능")
      case .yks:
        LocalizedStringResource(
          "Do well on the YKS", table: "Onboarding", comment: "An example goal")
      }

    return [
      (exam, false),
      (
        LocalizedStringResource(
          "Speak \(LocalExample.language) for a job interview", table: "Onboarding",
          comment: "An example goal; the language is one the learner could speak"),
        false
      ),
      (
        LocalizedStringResource(
          "Understand quantum physics", table: "Onboarding", comment: "An example goal"),
        false
      ),
      (
        LocalizedStringResource(
          "Learn music from scratch", table: "Onboarding", comment: "An example goal"),
        false
      ),
      (
        LocalizedStringResource(
          "How does inflation work?", table: "Onboarding",
          comment: "An example question for a quick explanation"),
        true
      ),
    ]
  }
}

/// Mirrors main's `useLocalGoalExample`.
private enum LocalExample {
  enum Exam {
    case abitur, bac, enem, exani, kyotsu, matura, maturita, sat, suneung, yks
  }

  static var exam: Exam {
    switch Locale.current.language.languageCode?.identifier {
    case "de": .abitur
    case "es": .exani
    case "fr": .bac
    case "it": .maturita
    case "ja": .kyotsu
    case "ko": .suneung
    case "pl": .matura
    case "pt": .enem
    case "tr": .yks
    default: .sat
    }
  }

  /// Named mid-sentence in its casing ("inglês", "Spanish").
  static var language: String {
    let spoken = Locale.current.language.languageCode?.identifier == "en" ? "es" : "en"
    return Locale.current.localizedString(forLanguageCode: spoken) ?? spoken
  }
}
