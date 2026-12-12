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
  /// The screen's, which leaves it as its visit ends; the box takes material only with it.
  var composer: MaterialComposer?
  var example: LocalizedStringResource?

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    if part == .examples {
      if composer?.items.isEmpty != false {
        GoalExamplesSection { words in
          goal.words = words
          router.sendGoal(
            words, composer: composer, canAttach: learner.canAttachMaterial, onboarding: onboarding,
            send: send)
        }
        .disabled(composer?.isSending ?? false)
      }
    } else {
      GoalEntrySections(
        words: $goal.words, isSection: part != .box, showsExamples: part == .whole,
        showsFreeNote: showsFreeNote, composer: part != .box ? composer : nil, example: example,
        onSubmit: send)
    }
  }

  private func send(_ words: String) {
    router.startGoal(
      SentGoal(words: words, material: part != .box ? composer?.items ?? [] : []),
      onboarding: onboarding)
  }
}

extension AppRouter {
  /// A guest holding material goes to sign-up first, and everything stays in the box; otherwise the
  /// goal goes once all its material is added.
  func sendGoal(
    _ words: String, composer: MaterialComposer?, canAttach: Bool, onboarding: OnboardingStore,
    send: @escaping (String) -> Void
  ) {
    guard let composer else {
      send(words)
      return
    }

    if !canAttach, !composer.items.isEmpty {
      composer.showsSignUp = true
      present(.signIn)
      return
    }

    composer.send(words: words, onboarding: onboarding) { _ in
      send(words)
    }
  }

  /// Sends what the box holds once it holds something to send: its words, or material alone.
  func submitGoal(
    _ words: String, composer: MaterialComposer?, learner: LearnerSummaryStore,
    onboarding: OnboardingStore, send: @escaping (String) -> Void
  ) {
    let goal = words.trimmingCharacters(in: .whitespacesAndNewlines)
    let hasMaterial = !(composer?.items.isEmpty ?? true)

    guard GoalEntrySubmission.isEnabled(words: goal, canSubmitEmpty: hasMaterial) else { return }

    sendGoal(
      goal, composer: composer, canAttach: learner.canAttachMaterial, onboarding: onboarding,
      send: send)
  }

  /// Opens the start flow already reading the goal, with its wait and then what it understood: the
  /// tap that sent it is what starts it.
  func startGoal(_ goal: SentGoal, onboarding: OnboardingStore) {
    onboarding.send(goal)
    open(.startGoal())
  }

  /// A box that takes no material carries a long paste or a lone link to Start, held there with
  /// the words, so nothing is cut at the words' limit. A text too long to read is refused whole.
  func carriesPaste(_ edit: TextEdit, words: String, onboarding: OnboardingStore) -> Bool {
    let item: BoxMaterial

    switch PastedMaterial(edit, limit: SentGoal.promptLimit) {
    case .inline:
      return false
    case .link(let url):
      item = BoxMaterial(kind: .link, value: url)
    case .text(let text):
      guard text.utf16.count <= PastedMaterial.maxTextLength else {
        return true
      }

      item = BoxMaterial(kind: .text, value: text)
    }

    startGoal(SentGoal(words: words, material: [item], isHeld: true), onboarding: onboarding)
    return true
  }
}

struct SentGoal {
  static let promptLimit = 2000

  var words: String
  /// All added by the time the goal is sent.
  var material: [BoxMaterial] = []
  /// Only as picked on "What do you want to do?" for this send: typed words say it themselves.
  var intent: MaterialIntent?
  /// Carried to Start from a box that takes no material, to send from there.
  var isHeld = false

  /// "Ask questions" starts no goal, so only the other choices go with the material.
  var sentMaterial: SentMaterial {
    let sources = material.compactMap(\.source)

    guard !sources.isEmpty else {
      return SentMaterial()
    }

    let intent: SentMaterial.Intent? =
      switch self.intent {
      case .exam: .exam
      case .understand: .understand
      case .questions, nil: nil
      }

    return SentMaterial(sourceIDs: sources.map(\.id), intent: intent)
  }

  var start: GoalStart {
    guard words.isEmpty, !material.isEmpty else {
      return .goal(words)
    }

    return switch intent {
    case nil: .choose
    case .questions: .questions
    case .exam: .goal(materialGoal(exam: true))
    case .understand: .goal(materialGoal(exam: false))
    }
  }

  private func materialGoal(exam: Bool) -> String {
    let titles = material.map { item in
      item.kind == .sent && item.source?.title?.isEmpty != false
        ? String(
          localized: "my notes", table: "Onboarding",
          comment: "Pasted material without a title, inside a goal")
        : item.title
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

enum DraftRevision {
  case words(String)
  case material([BoxMaterial])
}

extension SentGoal {
  /// Replacing files keeps the original words and intent. Rewriting the words instead
  /// keeps the original files and lets the new words say what they're for.
  init(draft: OnboardingDraft, keeping shown: [BoxMaterial] = [], revision: DraftRevision? = nil) {
    if case .material(let items) = revision {
      self.init(words: draft.prompt, material: items)
      switch draft.materialIntent {
      case .exam: intent = .exam
      case .understand: intent = .understand
      default: break
      }
      return
    }

    self.init(
      words: draft.prompt,
      material: draft.sources.map { sent in
        shown.first { $0.source?.id == sent.id }
          ?? BoxMaterial(
            sent: AttachedSource(id: sent.id, title: sent.title, readStatus: sent.readStatus))
      })

    if case .words(let replacement) = revision {
      words = replacement
    }
  }
}

extension OnboardingDraft {
  var materialToKeep: [BoxMaterial] {
    SentGoal(draft: self).material.filter { $0.source?.readStatus != .unreadable }
  }

  /// Main's: words sent with material that turn out to be a question are asked about that
  /// material, answered from its pages, instead of opening an explanation by themselves.
  var materialQuestion: String? {
    guard case .PathGoalUnderstandingExplain? = understanding?.value1, !sources.isEmpty else {
      return nil
    }

    return prompt
  }
}

/// What a goal is sent with; the draft keeps it, and gives it to the goal "Looks right" makes.
struct SentMaterial: Equatable, Sendable {
  typealias Intent = Components.Schemas.GoalUnderstandingInput.MaterialIntentPayload

  var sourceIDs: [String]?
  var intent: Intent?
}

enum GoalStart: Equatable {
  /// Material with no words: what it's for is asked first.
  case choose
  case questions
  case goal(String)
}

enum GoalEntrySubmission {
  static func isEnabled(words: String, canSubmitEmpty: Bool) -> Bool {
    !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || canSubmitEmpty
  }
}

/// Main's `GoalEntrySubmit`: in the box on a section, in the bottom bar on Start. It's pressable at
/// rest: pressed with nothing to send, it puts the caret in the box's words.
struct GoalEntrySubmit: View {
  let words: String
  var composer: MaterialComposer?
  let onSubmit: (String) -> Void

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.focusesBoxWords) private var focusesBoxWords

  var body: some View {
    BusyButton(isBusy: composer?.isSending ?? false) {
      if GoalEntrySubmission.isEnabled(
        words: words, canSubmitEmpty: !(composer?.items.isEmpty ?? true))
      {
        router.submitGoal(
          words, composer: composer, learner: learner, onboarding: onboarding, send: onSubmit)
      } else if let composer {
        composer.focus = .words
      } else {
        focusesBoxWords?()
      }
    } label: {
      if composer?.items.isEmpty == false {
        Text(
          "Continue", tableName: "Onboarding",
          comment: "Sends material to study or ask about")
      } else {
        Text(
          "Build my plan", tableName: "Onboarding",
          comment: "Sends the typed goal to start building a plan")
      }
    }
    .buttonStyle(.mainAction)
  }
}

struct GoalEntrySections: View {
  @Binding var words: String
  var isSection = false
  /// Start's screen sends from its bottom bar, so the box keeps only the paperclip.
  var sendsFromBar = false
  var showsExamples = true
  var showsFreeNote = false
  var error: GoalError?
  /// The screen's material: sending waits for what's still being added and adds pasted text
  /// first, so the goal goes with all of it.
  var composer: MaterialComposer?
  var example: LocalizedStringResource?
  let onSubmit: (String) -> Void

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    Section {
      MaterialBox(
        words: $words, composer: composer,
        lead: Text(
          "I want to", tableName: "Onboarding",
          comment: "The goal box's label, before the learner's words"),
        prompt: Text(example ?? placeholder),
        label: Text(
          "I want to", tableName: "Onboarding",
          comment: "The goal box's label, before the learner's words"),
        isReadOnly: composer?.isSending ?? false,
        carries: composer == nil
          ? { router.carriesPaste($0, words: words, onboarding: onboarding) } : nil,
        onSubmit: submit
      ) {
        if !sendsFromBar {
          GoalEntrySubmit(words: words, composer: composer, onSubmit: onSubmit)
            .controlSize(.large)
        }
      }
      .layoutBlock(.card)
      .keepsOffFold()
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)

      if let composer {
        MaterialBoxNotes(composer: composer)
          .listRowSeparator(.hidden)
          .listRowInsets(.top, 4)
      }
    } header: {
      if isSection {
        SectionTitle(
          Text(
            "Start a goal", tableName: "Onboarding",
            comment: "Title of the section where a learner types a new goal"))
      }
    } footer: {
      // The sign-up line under the box says it already.
      if showsFreeNote,
        !(composer.map { MaterialBoxNotes.showsSignUp($0, learner: learner) } ?? false)
      {
        SectionFooter {
          Text(
            "Start free, no account needed.", tableName: "Onboarding",
            comment: "Under onboarding's steps for a visitor or a guest")
        }
      }
    }

    if let error {
      GoalErrorSection(error: error)
    }

    if showsExamples, composer?.items.isEmpty != false {
      GoalExamplesSection { example in
        words = example
        submit(example)
      }
      // A goal waiting on its material goes as the box shows it.
      .disabled(composer?.isSending ?? false)
    }
  }

  private func submit() {
    submit(words)
  }

  private func submit(_ words: String) {
    router.submitGoal(
      words, composer: composer, learner: learner, onboarding: onboarding, send: onSubmit)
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
