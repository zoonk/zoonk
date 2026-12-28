import SwiftUI

/// Sending opens the start flow, which reads the words right away: the tap is what starts it. A
/// visitor becomes a guest when they send.
struct GoalStartEntry: View {
  enum Part {
    case whole
    /// The catalog's box: only the words and "Build my plan", since the courses below are its
    /// examples.
    case box
  }

  var part = Part.whole
  /// As on main, the box is titled only under sections of the page's own, such as practice.
  var keepsTitle = false
  /// The app's front door: a visitor or a guest reads that starting needs no account.
  var notesFreeStart = false
  /// Kept by the screen, so folding or unfolding iPhone Duo keeps what the learner typed.
  @Binding var goal: SentGoal
  /// The screen's, which leaves it as its visit ends; the box takes material only with it.
  var composer: MaterialComposer?
  var example: LocalizedStringResource?
  /// One quiet line under the box, such as who made the page it's on.
  var note: Text?
  /// The company that pays for what they learn alone.
  var coveredBy: String?

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    GoalEntrySections(
      words: $goal.words, isSection: part != .box && keepsTitle, showsLessons: part == .whole,
      notesFreeStart: notesFreeStart, composer: part != .box ? composer : nil, example: example,
      note: note, coveredBy: coveredBy, onSubmit: send)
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
  /// The draft the material was added to, whose answered questions still hold.
  var answersFrom: String?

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

    return SentMaterial(
      sourceIDs: sources.map(\.id), intent: intent, answersFrom: answersFrom)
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
      self.init(words: draft.prompt, material: items, answersFrom: draft.id)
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

  /// The words name material the learner has and didn't send with them.
  var offersMaterial: Bool {
    guard status == .understood else { return false }

    return switch understanding?.value1 {
    case .PathGoalUnderstandingGoals(let goals): goals.offersMaterial == true
    case .PathGoalUnderstandingUnclear(let unclear): unclear.offersMaterial == true
    default: false
    }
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
  var answersFrom: String?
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
  /// The start page's bar goes on to the buddy or the overview, so it says Continue.
  var continues = false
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
      if continues || composer?.items.isEmpty == false {
        Text(
          "Continue", tableName: "Onboarding",
          comment: "Sends the typed goal, or material to study or ask about")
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
  /// Main's: "Try a lesson" under the box, where a goal is typed.
  var showsLessons = true
  var notesFreeStart = false
  var error: GoalError?
  /// The screen's material: sending waits for what's still being added and adds pasted text
  /// first, so the goal goes with all of it.
  var composer: MaterialComposer?
  var example: LocalizedStringResource?
  var note: Text?
  var coveredBy: String?
  let onSubmit: (String) -> Void

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    Section {
      let label = Text(
        "I want to", tableName: "Onboarding",
        comment: "The goal box's label, before the learner's words")
      MaterialBox(
        words: $words, composer: composer,
        lead: composer?.items.isEmpty == false ? nil : label,
        prompt: Text(example ?? Self.placeholder), label: label,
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
      .pageStart()
      .layoutBlock(.card)
      .keepsOffFold()
      .listRowSeparator(.hidden)

      if let composer {
        MaterialBoxNotes(composer: composer)
          .listRowSeparator(.hidden)
          .rowInsets(.top, 4)
      }

      // As on main's home page; the sign-up line takes its place, since it says an account is needed.
      if notesFreeStart,
        !(composer.map { MaterialBoxNotes.showsSignUp($0, learner: learner) } ?? false)
      {
        Text(
          "Start free, no account needed.", tableName: "Onboarding",
          comment: "Under the goal box on a visitor's or a guest's Today"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .listRowSeparator(.hidden)
        .rowInsets(.top, 4)
      }

      if let note {
        note
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .listRowSeparator(.hidden)
          .rowInsets(.top, 4)
      }

      if let coveredBy {
        PaidByNote(company: coveredBy)
          .listRowSeparator(.hidden)
          .rowInsets(.top, 4)
      }

      if showsLessons, composer?.items.isEmpty != false {
        // A goal waiting on its material goes as the box shows it.
        TryLessonCard(isDisabled: composer?.isSending ?? false)
          .listRowSeparator(.hidden)
          .rowInsets(.top, 12)
      }
    } header: {
      if isSection {
        SectionTitle(
          Text(
            "Start a goal", tableName: "Onboarding",
            comment: "Title of the section where a learner types a new goal"))
      }
    }

    if let error {
      GoalErrorSection(error: error)
    }

  }

  private func submit() {
    router.submitGoal(
      words, composer: composer, learner: learner, onboarding: onboarding, send: onSubmit)
  }

  /// The empty goal box's example, as a local learner would put it.
  static let placeholder = LocalizedStringResource(
    "get ready for the SAT, speak Spanish…", table: "Onboarding",
    comment:
      "The empty goal box's example after “I want to”: an exam, then a language. Each language shows its own learners' example here, not a translation: the main exam its students take, and English as the language to speak. In Brazilian Portuguese “passar no Enem, falar inglês…”."
  )
}

/// The start page's examples under "Try a lesson": an exam, a language, a subject and a quick
/// question, as a local learner would put them. A tap sends one as the goal.
struct GoalExamples: View {
  let isDisabled: Bool
  let send: (String) -> Void

  var body: some View {
    Section {
      example(
        String(
          localized: "Get ready for the SAT", table: "Onboarding",
          comment:
            "An example goal on the start page. Each language names the main exam its own students take, not the SAT: in Brazilian Portuguese “Passar no Enem”."
        ),
        symbol: "graduationcap")
      example(
        String(
          localized: "Speak Spanish for a job interview", table: "Onboarding",
          comment:
            "An example goal on the start page: a language for a reason. Outside English, the language is English: in Brazilian Portuguese “Falar inglês em uma entrevista de emprego”."
        ),
        symbol: "translate")
      example(
        String(
          localized: "Understand quantum physics", table: "Onboarding",
          comment: "Example goal on the start page: a subject to learn"),
        symbol: "book")
      example(
        String(
          localized: "How does inflation work?", table: "Onboarding",
          comment: "Example on the start page: a question explained in a few minutes"),
        symbol: "bolt", tint: .warning, minutes: 5)
    } header: {
      SectionTitle(
        Text(
          "Examples", tableName: "Onboarding",
          comment: "Over goals a learner can tap to start with, on the start page"))
    }
    .disabled(isDisabled)
  }

  private func example(
    _ words: String, symbol: String, tint: Color = .mutedForeground, minutes: Int? = nil
  ) -> some View {
    Button {
      send(words)
    } label: {
      ListRow(Text(verbatim: words)) {
        RowSymbol(symbol)
          .foregroundStyle(tint)
      } trailing: {
        if let minutes {
          Text(studyDuration(minutes: minutes))
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }
      }
      .disclosureChevron()
      .contentShape(.rect)
    }
    .tint(.primary)
  }
}
