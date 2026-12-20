import SwiftUI

/// A goal made from a draft's card, owned by the visit to the draft's page. While it's made, the
/// card's controls wait, Back included, as main's do, so the goal is made once and its setup opens
/// from the card the learner confirmed.
@MainActor
@Observable
final class DraftCreation {
  private(set) var isCreating = false
  var error: GoalError?
  @ObservationIgnored private var leadsOn: Task<Void, Never>?

  var canLeave: Bool { !isCreating }

  /// Only a draft read since a create from it that this device can't vouch for (the store or the
  /// visit marks it stale then) and that names no goal: one made from it opens that goal's setup.
  static func canCreate(from card: Resource<OnboardingDraft>) -> Bool {
    card.freshValue.map { $0.goalId == nil } ?? false
  }

  /// The write is the learner's, not the visit's: it finishes whatever happens to the screen. What
  /// its answer leads to (`then`, or the error it shows) is the visit's, and ends when it leaves.
  @discardableResult
  func create<Value: Sendable>(
    from card: Resource<OnboardingDraft>, _ write: @escaping @MainActor () async throws -> Value,
    then: @escaping @MainActor (Value) -> Void
  ) -> Task<Void, Never>? {
    guard !isCreating, Self.canCreate(from: card) else {
      return nil
    }

    isCreating = true
    error = nil
    let sent = Task { try await write() }

    leadsOn = Task {
      defer { isCreating = false }

      do {
        let created = try await sent.value
        try Task.checkCancellation()
        then(created)
      } catch is CancellationError {
      } catch {
        if !Task.isCancelled {
          self.error = GoalError.creating(error)
        }
      }
    }

    return leadsOn
  }

  /// The visit left while its goal was being made: its answer opens nothing, and since this device
  /// no longer waits for it, the draft is read again on the next visit.
  func leave(_ card: Resource<OnboardingDraft>) {
    guard isCreating else {
      return
    }

    leadsOn?.cancel()
    card.invalidate(rereadsWhileShown: false)
  }
}

/// Only a card confirmed on this visit can be revisited from its questions. The snapshot keeps
/// the room for goals the card had before confirming, even when that used the last place.
@MainActor
@Observable
final class DraftVisit {
  struct Confirmation {
    let draft: OnboardingDraft
    let goals: OnboardingStore.CreatedGoals

    func matches(_ view: GoalOnboarding) -> Bool {
      !view.planRevealed && view.goal.status == .active && view.onboardingID == draft.id
        && goals.ids.contains(view.goal.id) && Set(view.goalIds) == Set(goals.ids)
    }
  }

  var confirmation: Confirmation? {
    didSet { editError = nil }
  }
  private(set) var isReleasing = false
  var editError: GoalError?

  func releaseForEdit(using onboarding: OnboardingStore) async throws -> Bool {
    guard let confirmation else { return true }
    guard !isReleasing else { throw OnboardingError.failed(.unavailable) }
    isReleasing = true
    defer { isReleasing = false }

    do {
      try await onboarding.releaseConfirmedSetup(
        draftID: confirmation.draft.id, goalIDs: confirmation.goals.ids)
      self.confirmation = nil
      return true
    } catch let refusal as OnboardingError where refusal.isAnswer {
      editError = GoalError.creating(refusal)
      return false
    }
  }
}

struct ReadDraftView: View {
  let card: Resource<OnboardingDraft>
  let visit: DraftVisit
  let draft: OnboardingDraft
  let creation: DraftCreation
  /// Sent in this flow just now: a question opens its explanation by itself.
  let sentHere: Bool
  let onRewrite: (DraftRevision) -> Void
  let onBack: () -> Void
  /// A goal made from the card opens its setup, and over it what the press asked for.
  let onCreated: (String, GoalOpens) -> Void

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  /// The learner opened what was read of the goal, over the overview. Material that couldn't be
  /// read opens it at once.
  @State private var editing: Bool?
  /// The buddy was chosen on this visit, so the overview follows it.
  @State private var pickedBuddy = false
  @State private var pressed: OverviewPress?

  /// The card's controls wait while its goal is made, and while a draft read again since may
  /// already have one.
  private var isWaiting: Bool {
    creation.isCreating || (visit.confirmation == nil && !DraftCreation.canCreate(from: card))
  }

  var body: some View {
    outcome
  }

  @ViewBuilder private var outcome: some View {
    switch draft.understanding?.value1 {
    case .PathGoalUnderstandingUnknown: EmptyView()
    case .PathGoalUnderstandingGoals(let understood):
      Group {
        if draft.offersChoice, !(editing ?? draft.hasUnreadMaterial),
          let goal = understood.goals.first?.draft, let guide = draft.guide?.value1
        {
          BuddyFirst(
            asks: guide.firstGoal && !pickedBuddy, isSaving: creation.isCreating,
            onPicked: { buddyPicked(understood: understood, guide: guide) }
          ) {
            GoalOverview(
              name: goal.displayName ?? goal.title, kind: GoalOverview.Kind(goal.kind.rawValue),
              guide: guide, busy: creation.isCreating ? pressed : nil, isDisabled: isWaiting,
              error: creation.error,
              onPress: { press in
                pressed = press
                confirm(understood, press: press)
              },
              onEdit: { editing = true })
          }
        } else {
          UnderstoodCard(
            visit: visit, draft: draft, understood: understood, isCreating: isWaiting,
            error: creation.error, onRewrite: onRewrite,
            onDone: draft.offersChoice ? { editing = false } : nil
          ) {
            confirm(understood, press: nil)
          }
        }
      }
      .onChange(of: draft) {
        // The draft is read again when the learner's goals or plan change, and it may have room by
        // then, such as after getting Plus; nil is no cap.
        if creation.error?.limit == .activeGoals, draft.activeGoalsLeft != 0 {
          creation.error = nil
        }
      }
    case .PathGoalUnderstandingExplain(let explain):
      ExplainOutcome(
        goal: draft.prompt, question: explain.question, isStarting: isWaiting,
        error: creation.error
      ) {
        startExplanation(question: explain.question)
      }
      .task {
        // Right after sending, a question opens its explanation by itself; coming back, it waits for a tap.
        if sentHere, creation.error == nil, !isWaiting {
          startExplanation(question: explain.question)
        }
      }
    case .PathGoalUnderstandingInstrument(let instrument):
      InstrumentOutcome(
        goal: draft.prompt, instrument: instrument.instrument, isStarting: isWaiting,
        error: creation.error
      ) {
        create {
          try await onboarding.createMusicianship(draft: draft, instrument: instrument.instrument)
        } then: { goals in
          onCreated(goals.first, .setup(tailor: false))
          router.celebrate(goals.missions)
        }
      }
    case .PathGoalUnderstandingStatus(let declined) where declined.status == .unsafe:
      DeclinedOutcome(goal: draft.prompt, onRetry: onBack)
    case .PathGoalUnderstandingStatus(let unclear):
      UnclearOutcome(goal: draft.prompt, reason: unclear.unclearReason) { onRewrite(.words($0)) }
    case nil:
      UnclearOutcome(goal: draft.prompt, reason: nil) { onRewrite(.words($0)) }
    }
  }

  /// `press` is what the overview's press asked for; the card's "Looks right" and the buddy's
  /// Continue open the goal's setup, which asks what's required, then shows the overview.
  private func confirm(
    _ understood: Components.Schemas.PathGoalUnderstandingGoals, press: OverviewPress?
  ) {
    if let confirmation = visit.confirmation {
      onCreated(
        confirmation.goals.first, GoalOpens(press, firstLesson: confirmation.goals.firstLesson))
      return
    }

    creation.create(from: card) {
      try await onboarding.createGoals(
        understood.startableGoals(left: draft.activeGoalsLeft).map(\.draft),
        from: draft.id, timeZone: draft.timeZone, questionsLater: press == .lesson)
    } then: { goals in
      visit.confirmation = DraftVisit.Confirmation(draft: draft, goals: goals)
      onCreated(goals.first, GoalOpens(press, firstLesson: goals.firstLesson))
      router.celebrate(goals.missions)
    }
  }

  /// A goal with a question it can't be planned without is made with the buddy's press, so its
  /// setup asks that question next; any other goal shows its overview first.
  private func buddyPicked(
    understood: Components.Schemas.PathGoalUnderstandingGoals, guide: OnboardingGuide
  ) {
    pickedBuddy = true

    if guide.requiredLeft {
      confirm(understood, press: nil)
    }
  }

  private func startExplanation(question: String) {
    creation.create(from: card) {
      try await onboarding.createExplanation(draft: draft, question: question)
    } then: { goals in
      router.dismissTask()
      router.open(.explain(goalId: goals.first))
      router.celebrate(goals.missions)
    }
  }

  private func create(
    _ write: @escaping @MainActor () async throws -> OnboardingStore.CreatedGoals,
    then: @escaping @MainActor (OnboardingStore.CreatedGoals) -> Void
  ) {
    creation.create(from: card, write, then: then)
  }
}

private struct UnderstoodCard: View {
  let visit: DraftVisit
  let draft: OnboardingDraft
  let understood: Components.Schemas.PathGoalUnderstandingGoals
  let isCreating: Bool
  let error: GoalError?
  let onRewrite: (DraftRevision) -> Void
  /// Set when the learner opened the card from the goal's choice: "Done" closes it, and the goal is
  /// started from the choice.
  var onDone: (() -> Void)?
  let onConfirm: () -> Void

  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var rewriting = false
  @State private var openedWords = false
  @State private var editingMaterial = false
  @State private var replacement = MaterialComposer()
  @State private var editing: FieldEdit?
  @State private var choosingVariety: VarietyChoice?
  @State private var choosingCountry: VarietyChoice?
  @State private var choosingFocus: VarietyChoice?
  @State private var choosingAim: VarietyChoice?
  @State private var countryAsked: Set<Int> = []
  @State private var edit = RowEdit()

  private struct FieldEdit: Equatable {
    let goal: Int
    let field: UnderstoodField
  }

  private struct VarietyChoice: Identifiable {
    let goal: Int

    var id: Int { goal }
  }

  var body: some View {
    ZoonkList {
      RewritableWords(
        words: draft.prompt, rewriting: $rewriting, isDisabled: isCreating,
        readsAgainQuietly: onDone != nil, onRewrite: { onRewrite(.words($0)) })

      StepHeader(title: Text("Here’s what we understood", tableName: "Onboarding"))

      if let editError = visit.editError {
        GoalErrorSection(error: editError)
      }

      ForEach(startable, id: \.self) { index in
        Section {
          ForEach(rows(goal: index)) { row in
            UnderstoodRowView(
              row: row,
              timeZone: draft.timeZone,
              edit: edit,
              isEditing: editing == row.field.map { FieldEdit(goal: index, field: $0) },
              onEdit: { isEditing in
                if row.editsMaterial {
                  guard !isCreating, !rewriting, editing == nil else { return }
                  replacement = MaterialComposer(items: draft.materialToKeep)
                  editingMaterial = true
                } else if row.field == .targetRegion {
                  choosingVariety = isEditing ? VarietyChoice(goal: index) : nil
                } else if row.field == .contentCountry {
                  choosingCountry = isEditing ? VarietyChoice(goal: index) : nil
                } else if row.field == .languageFocus {
                  choosingFocus = isEditing ? VarietyChoice(goal: index) : nil
                } else if !row.aimChoices.isEmpty {
                  choosingAim = isEditing ? VarietyChoice(goal: index) : nil
                } else {
                  editing = isEditing ? row.field.map { FieldEdit(goal: index, field: $0) } : nil
                }
              },
              onSave: { value in await save(field: row.field, goal: index, value: value) })
          }
        }
      }

      // A goal the card can't start yet shows only its name, with what unlocks it right under it:
      // the card can't change its details, which its own setup and Plan show once it starts.
      if !locked.isEmpty {
        // Only goals started from this card make the rest wait in the learner's goals.
        let waits = !startable.isEmpty

        Section {
          ForEach(locked, id: \.self) { index in
            if let name = lockedName(goal: index) {
              UnderstoodRowView(
                row: name, timeZone: draft.timeZone, edit: edit, isEditing: false,
                onEdit: { _ in }, onSave: { _ in false }
              )
              .listRowSeparator(
                waits && index == locked.last ? .hidden : .automatic, edges: .bottom)
            }
          }

          if waits {
            LockedGoalsNote(
              count: locked.count,
              isGuest: isGuest,
              offersRemedy: error?.limit?.isPlusLimit != true && error?.needsAccount != true
            )
            .listRowSeparator(.hidden, edges: .top)
          }
        }
      }

      if plusLimit == nil, let shownError {
        GoalErrorSection(error: shownError)
      }
    }
    .bottomBar(note: plusLimit.map(limitWords)) {
      OpeningClock(availableAt: shownError?.limit?.availableAt) { now in
        stepButtons(now)
      }
    }
    // Opened from the choice, the words are open to change, unless material needs fixing first.
    .onAppear {
      if onDone != nil, !openedWords, !draft.hasUnreadMaterial {
        openedWords = true
        rewriting = true
      }
    }
    .sheet(isPresented: $editingMaterial, onDismiss: { replacement.leave() }) {
      MaterialEditor(composer: replacement) {
        guard editingMaterial, !isCreating else { return }
        editingMaterial = false
        onRewrite(.material(replacement.items))
      }
    }
    .sheet(item: $choosingCountry) { choice in
      countryPicker(goal: choice.goal)
    }
    .sheet(item: $choosingFocus) { choice in
      if let focus = rows(goal: choice.goal).first(where: { $0.field == .languageFocus })?.focus {
        LanguageFocusChoicesSheet(
          focus: focus.value, callsRequirePlus: focus.callsRequirePlus
        ) { picked in
          await save(field: .languageFocus, goal: choice.goal, value: picked.rawValue)
        }
        .zoonkSheet()
      }
    }
    .sheet(item: $choosingAim) { choice in
      if let languageAim = languageAim(goal: choice.goal) {
        AimChoicesSheet(languageAim: languageAim) { aim in
          await save(field: .targetScore, goal: choice.goal, value: aim)
        }
        .zoonkSheet()
      }
    }
    .sheet(item: $choosingVariety) { choice in
      if let variety = variety(goal: choice.goal) {
        LanguageVarietySheet(variety: variety) { region in
          await save(field: .targetRegion, goal: choice.goal, value: region)
        }
        .zoonkSheet()
      }
    }
  }

  @ViewBuilder
  private func stepButtons(_ now: Date) -> some View {
    // Main's: while a row is edited, the bar is its Cancel and Save, and nothing is confirmed.
    if editing != nil {
      StepButtons(
        canContinue: edit.canSave,
        canSkip: !edit.isSaving,
        continueLabel: Text(
          "Save", tableName: "Onboarding", comment: "Saves a fix to an understood fact"),
        skipLabel: Text(
          "Cancel", tableName: "Onboarding", comment: "Stops fixing an understood fact"),
        onContinue: { edit.save() }
      ) {
        editing = nil
      }
      .environment(\.isSavingAnswer, edit.isSaving)
    } else if let onDone {
      StepButtons(
        continueLabel: Text(
          "Done", tableName: "Onboarding",
          comment: "[button] Finishes an interaction, dismisses a screen, or returns from a result."
        ),
        skipLabel: Text(
          "Fix something", tableName: "Onboarding",
          comment: "Opens the typed words to change and read again"),
        onContinue: onDone,
        onSkip: rewriting ? nil : { rewriting = true })
    } else if let plusLimit, GoalLimitGate(plusLimit, at: now) != nil {
      GoalLimitActions(limit: plusLimit)
    } else if !(startable.isEmpty && !isGuest), shownError?.limit?.holdsStart(at: now) != true,
      shownError?.needsAccount != true
    {
      StepButtons(
        canContinue: !rewriting,
        canSkip: !isCreating && !rewriting,
        continueLabel: Text(
          "Looks right", tableName: "Onboarding",
          comment: "Confirms what was understood and creates the goals"),
        skipLabel: Text(
          "Fix something", tableName: "Onboarding",
          comment: "Opens the typed words to change and read again"),
        onContinue: onConfirm
      ) {
        rewriting = true
      }
      .environment(\.isSavingAnswer, isCreating)
    }
  }

  @ViewBuilder
  private func countryPicker(goal index: Int) -> some View {
    if understood.goals.indices.contains(index) {
      let goal = understood.goals[index]

      CountryPickerSheet(
        title: Text(
          "Country", tableName: "Plan",
          comment:
            "Title of the sheet that picks a language goal's country, such as Argentina; the row that opens it says Language"
        ),
        language: (try? UnderstoodFacts(goal.draft))?.language ?? OnboardingAPI.language,
        suggested: .init(suggested: goal.suggested),
        selected: ContentCountry(goal.contentCountry)?.code
      ) { choice in
        // Nothing is built yet, so a pick saves on the draft without asking.
        await save(field: .contentCountry, goal: index, value: choice.code)
      }
      .zoonkSheet()
    }
  }

  /// The aims the card's aim row picks from: nothing is planned yet, so they show no dates.
  private func languageAim(goal index: Int) -> LanguageAimView? {
    guard understood.goals.indices.contains(index) else {
      return nil
    }

    return understood.goals[index].languageAim.flatMap {
      try? PracticeJSON.recode($0, as: LanguageAimView.self)
    }
  }

  private func variety(goal index: Int) -> LanguageVariety? {
    guard understood.goals.indices.contains(index) else {
      return nil
    }

    let goal = understood.goals[index]
    let facts = try? UnderstoodFacts(goal.draft)

    return LanguageVariety(
      language: facts?.targetLanguage, region: facts?.targetRegion, choices: goal.regionChoices)
  }

  private var isGuest: Bool {
    learner.summary.value?.identity.isAnonymous == true
  }

  /// A full card's way on for a guest is a free account, which has room; for an account it's a
  /// pause or Plus.
  private var shownError: GoalError? {
    guard startable.isEmpty, isGuest else {
      return error
    }

    return GoalError(message: GoalLimitReason.guest.message, needsAccount: true, limit: .guest)
  }

  /// Main's `GoalLimitBar`: a limit only subscribing lifts takes the start's place in the bar, its
  /// words over it, while it holds.
  private var plusLimit: GoalLimitReason? {
    if startable.isEmpty, !isGuest {
      return .activeGoals
    }

    return shownError?.limit.flatMap { $0.isPlusLimit ? $0 : nil }
  }

  private func limitWords(_ limit: GoalLimitReason) -> BarNote {
    BarNote {
      OpeningClock(availableAt: limit.availableAt) { now in
        if let gate = GoalLimitGate(limit, at: now) {
          GateWords(title: gate.title, line: gate.line)
            .announcesAlert(gate.said)
        }
      }
    }
  }

  private var startable: Range<Int> {
    understood.startableGoals(left: draft.activeGoalsLeft).indices
  }

  private var locked: Range<Int> {
    startable.upperBound..<understood.goals.endIndex
  }

  private func lockedName(goal index: Int) -> UnderstoodRow? {
    guard var name = rows(goal: index).first(where: { $0.field == .displayName }) else {
      return nil
    }

    name.field = nil
    return name
  }

  private func rows(goal index: Int) -> [UnderstoodRow] {
    // Only a subscription has no cap on goals, as main reads it.
    let rows = UnderstoodRows.rows(
      for: understood.goals[index], countryAsked: countryAsked.contains(index),
      callsRequirePlus: draft.activeGoalsLeft != nil,
      today: GoalDate.today(now: .now, timeZone: draft.timeZone))

    // The material goes with the first goal that starts, so it leaves when none can.
    guard index == 0, !startable.isEmpty else {
      return rows
    }

    return rows
      + [
        UnderstoodRows.materialRow(sources: draft.sources, missing: draft.materialMissing)
      ].compactMap(\.self)
  }

  /// False when it couldn't be saved, so the editor stays open to try again. It goes on when the
  /// editor or the sheet that asked closes first: an edit may have to undo the goals made before it.
  private func save(field: UnderstoodField?, goal: Int, value: String?) async -> Bool {
    await Task { await edit(field: field, goal: goal, value: value) }.value
  }

  private func edit(field: UnderstoodField?, goal: Int, value: String?) async -> Bool {
    guard let field else {
      return false
    }

    if visit.confirmation != nil, field.editor == .text, let value,
      rows(goal: goal).first(where: { $0.field == field })?.editValue == value
    {
      editing = nil
      return true
    }

    if field == .targetRegion {
      countryAsked.insert(goal)
    }

    do {
      guard try await visit.releaseForEdit(using: onboarding) else {
        editing = nil
        return true
      }
      try await onboarding.revise(draftID: draft.id, field: field, goal: goal, value: value)

      // The learner may be fixing another row by now, whose editor stays open.
      if editing == FieldEdit(goal: goal, field: field) {
        editing = nil
      }

      return true
    } catch is CancellationError {
      return true
    } catch {
      return false
    }
  }
}

/// A guest's next step is a free account, which follows more goals at once; an account's is Plus.
/// Main's note under the goals a card can't start yet: the gate, in place.
private struct LockedGoalsNote: View {
  let count: Int
  let isGuest: Bool
  let offersRemedy: Bool

  var body: some View {
    if !isGuest {
      if offersRemedy {
        SubscribeGate(title: subscriberTitle, line: pauseLine)
      } else {
        GateWords(title: subscriberTitle, line: pauseLine)
      }
    } else if offersRemedy {
      CreateAccountGate(title: guestTitle)
    } else {
      GateWords(title: guestTitle)
    }
  }

  private var subscriberTitle: Text {
    Text(
      "More goals at once need a subscription", tableName: "Onboarding",
      comment:
        "Over the goals a card can't start yet, because the learner studies as many goals at once as their plan allows; they wait in their goal list"
    )
  }

  private var pauseLine: Text {
    count == 1
      ? Text(
        "Pause another goal to start this one.", tableName: "Onboarding",
        comment: "Under the one goal a card can't start yet; pausing a goal keeps its progress")
      : Text(
        "Pause another goal to start one of these.", tableName: "Onboarding",
        comment: "Under the goals a card can't start yet; pausing a goal keeps its progress")
  }

  private var guestTitle: Text {
    Text(
      "More goals at once come with a free account", tableName: "Onboarding",
      comment:
        "Over the goals a card a guest can't start yet: without an account they study one goal at a time; the goals wait and come with them when they sign up"
    )
  }
}

extension Components.Schemas.PathGoalUnderstandingGoals {
  fileprivate func startableGoals(left: Int?) -> ArraySlice<Components.Schemas.PathUnderstoodGoal> {
    goals.prefix(left ?? goals.count)
  }
}

private struct RewritableWords: View {
  let words: String
  @Binding var rewriting: Bool
  let isDisabled: Bool
  /// The screen's bar holds a filled button meanwhile, so this one is outlined.
  var readsAgainQuietly = false
  let onRewrite: (String) -> Void

  @State private var value = ""

  private func rewrite() {
    let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !isDisabled, !trimmed.isEmpty else { return }
    rewriting = false
    onRewrite(trimmed)
  }

  var body: some View {
    if rewriting {
      Section {
        MultilineTextField(
          text: $value, limit: SentGoal.promptLimit, lines: 1...8, label: label,
          returnKey: .go, onSubmit: rewrite
        )
        .onAppear { value = words }

        ButtonRow {
          Button(action: rewrite) {
            Text("Read it again", tableName: "Onboarding", comment: "Reads the changed words again")
          }
          .buttonStyle(ZoonkButtonStyle(variant: readsAgainQuietly ? .outline : .main))
          .disabled(isDisabled || value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

          Button(role: .cancel) {
            rewriting = false
          } label: {
            Text("Cancel", tableName: "Onboarding", comment: "Stops changing the typed words")
          }
          .buttonStyle(.borderless)
        }
      } header: {
        label
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      } footer: {
        SectionFooter {
          Text(
            "We’ll read it again. To fix one detail, use its pencil below.",
            tableName: "Onboarding",
            comment: "Under the typed words while they're being changed")
        }
      }
    } else {
      LearnerBubble(words: words)
        .listRowSeparator(.hidden)
    }
  }

  private var label: Text {
    Text("What you wrote", tableName: "Onboarding")
  }
}

/// The row being edited, for the bar's Save: what it saves and whether it can.
@MainActor @Observable
private final class RowEdit {
  var save: () -> Void = {}
  var canSave = false
  var isSaving = false
}

private struct UnderstoodRowView: View {
  let row: UnderstoodRow
  let timeZone: String
  let edit: RowEdit
  let isEditing: Bool
  let onEdit: (Bool) -> Void
  let onSave: (String) async -> Bool

  @State private var isSaving = false
  @State private var failed = false

  var body: some View {
    if isEditing, let field = row.field {
      RowEditor(row: row, field: field, timeZone: timeZone, edit: edit, onSave: onSave)
    } else {
      VStack(alignment: .leading, spacing: 10) {
        fact

        if suggestedDate != nil || !choiceDates.isEmpty {
          dateChoices
        }
      }
    }
  }

  private var today: String {
    GoalDate.today(now: .now, timeZone: timeZone)
  }

  /// Only days core would save are offered.
  private var dateRange: ClosedRange<Date> {
    GoalDate.range(today: today)
  }

  private var suggestedDate: String? {
    row.suggestedDate.flatMap { offers($0) ? $0 : nil }
  }

  private var choiceDates: [String] {
    row.choiceDates.filter(offers)
  }

  private func offers(_ date: String) -> Bool {
    UnderstoodRows.day(date).map(dateRange.contains) ?? false
  }

  private var dateChoices: some View {
    VStack(alignment: .leading, spacing: 6) {
      ButtonRow {
        if let suggested = suggestedDate {
          UseDateButton(isBusy: isSaving) { use(suggested) }
        }

        ForEach(choiceDates, id: \.self) { date in
          Button {
            use(date)
          } label: {
            Text(PlanDate.text(date, today: today))
          }
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
      .disabled(isSaving)

      if failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t save. Try again.", table: "Onboarding",
            comment: "A change couldn't be saved")
        )
        .typeStyle(.note)
      }
    }
  }

  private func use(_ date: String) {
    isSaving = true
    failed = false

    Task {
      failed = !(await onSave(date))
      isSaving = false
    }
  }

  private var fact: some View {
    Group {
      HStack(alignment: .firstTextBaseline) {
        VStack(alignment: .leading, spacing: 4) {
          Text(row.label)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)

          // Material that's all gone leaves only its note.
          if !row.value.isEmpty || !row.valueFacts.isEmpty {
            HStack(alignment: .firstTextBaseline) {
              Group {
                if row.valueFacts.isEmpty { Text(row.value) } else { FactSegments(row.valueFacts) }
              }
              .typeWeight(.medium)
              if let badge = row.badge {
                Text(badge)
                  .typeStyle(.meta)
                  .foregroundStyle(.mutedForeground)
              }
            }
          }

          if !row.noteFacts.isEmpty {
            FactSegments(row.noteFacts)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          } else if let note = row.note, row.editsMaterial {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
              Image(systemName: "exclamationmark.triangle")
                .accessibilityHidden(true)
              Text(note)
            }
            .typeStyle(.note)
            .foregroundStyle(.warningText)
          } else if let note = row.note {
            Text(note)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }

          if let source = row.source {
            Link(destination: source.url) {
              Label {
                Text(
                  "Source: \(source.name)", tableName: "Onboarding",
                  comment: "Where an official fact comes from, a link to it"
                )
                .softLink()
              } icon: {
                Image(systemName: "arrow.up.right")
              }
              .labelStyle(SourceLinkLabelStyle())
              .typeStyle(.note)
            }
            .foregroundStyle(.mutedForeground)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        if row.canEdit {
          Button {
            onEdit(true)
          } label: {
            Label {
              Text(
                "Edit \(String(localized: row.label))", tableName: "Onboarding",
                comment: "Fixes one understood fact; names the fact")
            } icon: {
              // Main's: a row picked from a list opens it with a chevron; any other is fixed.
              Image(systemName: row.picksFromList ? "chevron.down" : "pencil")
            }
            .labelStyle(.iconOnly)
          }
          .buttonStyle(.borderless)
          .foregroundStyle(.mutedForeground)
        }
      }
      .accessibilityElement(children: .combine)
      .accessibilityActions {
        if row.canEdit {
          Button {
            onEdit(true)
          } label: {
            Text(
              "Edit \(String(localized: row.label))", tableName: "Onboarding",
              comment: "Fixes one understood fact; names the fact")
          }
        }
      }
    }
  }
}

private struct SourceLinkLabelStyle: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: 2) {
      configuration.title
      configuration.icon.imageScale(.small)
    }
  }
}

private struct RowEditor: View {
  let row: UnderstoodRow
  let field: UnderstoodField
  let timeZone: String
  let edit: RowEdit
  let onSave: (String) async -> Bool

  @State private var text = ""
  @State private var date = Date.now
  @State private var isSaving = false
  @State private var failed = false
  @FocusState private var isFocused: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if field.editor == .text {
        caption
      }

      switch field.editor {
      case .text where row.scripts != nil:
        if let scripts = row.scripts {
          ReadingScriptRows(
            scripts: scripts, saving: isSaving ? ReadingScript(rawValue: text) : nil
          ) {
            script in
            text = script.rawValue
            save()
          }
          .disabled(isSaving)
        }
      case .text:
        FittedTextInput(
          text: $text, limit: field == .displayName ? goalNameLimit : onboardingAnswerLimit
        ) { text, selection in
          LabeledTextField(text: text, selection: selection, prompt: Text(row.label)) {
            Text(row.label)
          }
          .focused($isFocused)
          .submitLabel(.done)
          .onSubmit(save)
        }
      case .date:
        // A picker's own label names it once: hidden, a compact picker can draw a short date.
        DatePicker(selection: $date, in: dateRange, displayedComponents: .date) {
          caption
        }
      }

      if failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t save. Try again.", table: "Onboarding",
            comment: "A change couldn't be saved")
        )
        .typeStyle(.note)
      }
    }
    .onAppear(perform: start)
    .onChange(of: canSave, initial: true) { edit.canSave = canSave }
    .onChange(of: isSaving, initial: true) { edit.isSaving = isSaving }
  }

  private var caption: some View {
    Text(row.label)
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
  }

  private var canSave: Bool {
    !(field.editor == .text && trimmed.isEmpty)
  }

  private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

  private var dateRange: ClosedRange<Date> {
    GoalDate.range(today: GoalDate.today(now: .now, timeZone: timeZone))
  }

  private func start() {
    edit.save = save
    let value = row.editValue ?? row.value

    switch field.editor {
    case .text:
      text = value
      isFocused = true
    case .date:
      // The picker shows a day outside its range as the nearest bound, so Save sends that one.
      let range = dateRange
      date = min(
        max(UnderstoodRows.day(value) ?? range.lowerBound, range.lowerBound), range.upperBound)
    }
  }

  private func save() {
    let value: String =
      switch field.editor {
      case .text:
        trimmed
      case .date:
        isoDay(date)
      }

    guard !value.isEmpty, !isSaving else {
      return
    }

    isSaving = true
    failed = false

    Task {
      failed = !(await onSave(value))
      isSaving = false
    }
  }
}

struct OutcomeHeader: View {
  @ScaledMetric(relativeTo: .title2) private var handInset = 4.0

  let systemImage: String
  let title: Text
  let description: Text

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        Image(systemName: systemImage)
          .typeStyle(.section.weight(.regular))
          .padding(.leading, systemImage == "hand.raised" ? -handInset : 0)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
        // Main's `OnboardingTitle`: the page's title.
        title
          .typeStyle(.pageTitle)
          .accessibilityAddTraits(.isHeader)
        description
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

private struct ExplainOutcome: View {
  let goal: String
  let question: String
  let isStarting: Bool
  let error: GoalError?
  let onStart: () -> Void

  var body: some View {
    ZoonkList {
      LearnerBubble(words: goal)
        .listRowSeparator(.hidden)

      OutcomeHeader(
        systemImage: "lightbulb",
        title: Text(question),
        description: Text(
          "We’ll write you a short explanation that takes about 5 minutes to read.",
          tableName: "Onboarding",
          comment:
            "Offers a quick explanation of the learner's question, written once they tap Explain it"
        ))

      if let error {
        GoalErrorSection(error: error)
      }
    }
    .bottomBar {
      if error?.needsAccount != true {
        StepButtons(
          continueLabel: Text(
            "Explain it", tableName: "Onboarding",
            comment: "Starts a quick explanation of the learner's question"),
          onContinue: onStart
        )
        .environment(\.isSavingAnswer, isStarting)
      }
    }
  }
}

/// Playing an instrument needs someone to hear you play, so it's a waitlist for now.
private struct InstrumentOutcome: View {
  let goal: String
  let instrument: String
  let isStarting: Bool
  let error: GoalError?
  let onStartMusicianship: () -> Void

  @Environment(OnboardingStore.self) private var onboarding
  @State private var waitlist: WaitlistOutcome?
  @State private var isJoining = false
  @State private var joinFailed = false

  var body: some View {
    ZoonkList {
      LearnerBubble(words: goal)
        .listRowSeparator(.hidden)

      OutcomeHeader(
        systemImage: "guitars",
        title: Text(
          "We can’t teach \(instrument) yet", tableName: "Onboarding",
          comment:
            "Title when the learner wants to play an instrument; the argument is the instrument in the learner's words, without an article, like 'guitar'"
        ),
        description: Text(
          "You can start with the basics of music today: reading notes, rhythm and training your ear.",
          tableName: "Onboarding", comment: "Why playing an instrument is a waitlist for now"))

      Section {
        Label {
          Text(
            "Musicianship for \(instrument): hear chords, read short melodies and keep the beat. No microphone needed.",
            tableName: "Onboarding", comment: "What a musicianship goal teaches")
        } icon: {
          Image(systemName: "music.note")
        }

        switch waitlist {
        case .joined:
          Text(Self.note(.joined))
            .foregroundStyle(.successText)
        case .signInRequired:
          Text(Self.note(.signInRequired))
          CreateAccountButton()
        case nil:
          if joinFailed {
            FailureLine(
              message: LocalizedStringResource(
                "That didn’t save. Try again.", table: "Onboarding",
                comment: "A change couldn't be saved"))
          }
        }
      }

      if let error {
        GoalErrorSection(error: error)
      }
    }
    .bottomBar {
      if error?.needsAccount != true {
        StepButtons(
          canSkip: waitlist != .joined,
          continueLabel: Text(
            "Start", tableName: "Onboarding", comment: "[start-button] Starts a musicianship goal"),
          skipLabel: Text(
            "Join waitlist", tableName: "Onboarding",
            comment: "Joins the waitlist for lessons that teach playing an instrument"),
          skipIcon: .notify,
          onContinue: onStartMusicianship
        ) {
          Task { await join() }
        }
        .environment(\.isSavingAnswer, isStarting || isJoining)
      }
    }
    .announcesStatus(waitlist.map(Self.note))
  }

  private static func note(_ outcome: WaitlistOutcome) -> String {
    switch outcome {
    case .joined:
      String(
        localized: "You’re on the list. We’ll let you know when lessons for playing are ready.",
        table: "Onboarding", comment: "After joining the instrument waitlist")
    case .signInRequired:
      String(
        localized: "Create an account so we can let you know.", table: "Onboarding",
        comment: "A guest or visitor tried to join the waitlist")
    }
  }

  private func join() async {
    isJoining = true
    joinFailed = false
    defer { isJoining = false }

    do {
      waitlist = try await onboarding.joinInstrumentWaitlist(instrument: instrument)
    } catch is CancellationError {
    } catch {
      joinFailed = true
    }
  }
}

/// Main's `DeclinedGoal`: on Start for a goal, and on a question's explanation for one it won't
/// answer.
struct DeclinedOutcome: View {
  let goal: String
  let onRetry: () -> Void

  var body: some View {
    ZoonkList {
      LearnerBubble(words: goal)
        .listRowSeparator(.hidden)

      OutcomeHeader(
        systemImage: "hand.raised",
        title: Text(
          "We can’t help with this goal", tableName: "Onboarding",
          comment: "A goal the app declines"),
        description: Text(
          "Zoonk doesn’t teach anything that could hurt you or others, gambling or ways to cheat. Is there something else you’d like to learn?",
          tableName: "Onboarding", comment: "Why a goal is declined"))
    }
    .bottomBar {
      StepButtons(
        continueLabel: Text(
          "New goal", tableName: "Onboarding",
          comment: "Goes back to write a different goal"),
        onContinue: onRetry)
    }
  }
}

/// Main's `UnclearGoal`: the learner answers here, and the answer is read with their goal as one
/// more line of it.
private struct UnclearOutcome: View {
  let goal: String
  let reason: Components.Schemas.PathGoalUnderstandingStatus.UnclearReasonPayload?
  let onAnswer: (String) -> Void

  @State private var answer: String?

  private var clarification: (title: Text, description: Text) {
    switch reason {
    case .exam:
      (
        Text(
          "Which exam are you taking?", tableName: "Onboarding",
          comment: "An exam with no name or subject"),
        Text(
          "Add its name or what it covers, like “IELTS” or “a biology test on cells”.",
          tableName: "Onboarding", comment: "What to add to an exam goal")
      )
    case .task:
      (
        Text(
          "What would you like to learn to do?", tableName: "Onboarding",
          comment: "A request to do a task for the learner"),
        Text(
          "We can teach you how to do it yourself, like writing an essay or fixing a bug.",
          tableName: "Onboarding", comment: "Turn a task into a skill to learn")
      )
    default:
      (
        Text(
          "What do you want to learn?", tableName: "Onboarding", comment: "A goal too vague to plan"
        ),
        Text(
          "Try something like “speak French on my trip” or “pass my driving test”.",
          tableName: "Onboarding", comment: "Examples of specific goals")
      )
    }
  }

  /// The learner's own words stay in the field, to finish instead of retype.
  var body: some View {
    let field = Binding(get: { answer ?? goal }, set: { answer = $0 })
    let words = field.wrappedValue.trimmingCharacters(in: .whitespacesAndNewlines)
    let canContinue = !words.isEmpty && words != goal && words.utf16.count <= SentGoal.promptLimit

    QuestionForm {
      StepHeader(title: clarification.title, description: clarification.description)

      // The start page's own box, as on main.
      let label = Text(
        "I want to", tableName: "Onboarding",
        comment: "The goal box's label, before the learner's words")
      MaterialBox(
        words: field, composer: nil, lead: label, label: label,
        onSubmit: { if canContinue { onAnswer(words) } }
      ) {
        Color.clear.frame(width: 1, height: 40)
      }
      .layoutBlock(.card)
      .listRowSeparator(.hidden)
    } buttons: {
      StepButtons(canContinue: canContinue) {
        onAnswer(words)
      }
    }
  }
}

/// A first goal's buddy comes before its overview, unless the learner picked one already. The
/// buddy is saved on the profile before the goal exists, so setup no longer asks for it.
private struct BuddyFirst<Overview: View>: View {
  let asks: Bool
  let isSaving: Bool
  let onPicked: () -> Void
  @ViewBuilder let overview: () -> Overview

  var body: some View {
    if asks {
      BuddyPick(isSaving: isSaving, onPicked: onPicked, overview: overview)
    } else {
      overview()
    }
  }
}

private struct BuddyPick<Overview: View>: View {
  let isSaving: Bool
  let onPicked: () -> Void
  @ViewBuilder let overview: () -> Overview

  @Environment(BuddyStore.self) private var buddies
  @State private var saving = VisitRequest<Int>()

  var body: some View {
    if saving.isRunning || buddies.status.value?.buddy.picked == false {
      BuddyQuestion(onAnswer: pick, failures: saving.outcome ?? 0)
        .environment(\.isSavingAnswer, isSaving || saving.isRunning)
        .onVisitEnd { saving.leave() }
    } else if buddies.status.value == nil, !buddies.status.lastReadFailed {
      StepLoading()
        .loads(buddies.status, refreshable: false)
    } else {
      overview()
    }
  }

  private func pick(_ answer: [String: Any]) {
    guard !saving.isRunning, !isSaving, let buddy = answer["buddy"] as? [String: Any],
      let kind = (buddy["kind"] as? String).flatMap(BuddyKind.init(rawValue:))
    else { return }

    let choice = BuddyChoice(kind: kind, name: buddy["name"] as? String, glasses: .round)
    let failures = saving.outcome ?? 0
    saving.run {
      switch await buddies.save(choice) {
      case .done: 0
      case .failed: failures + 1
      case .obsolete: nil
      }
    } then: { count in
      if count == 0 { onPicked() }
    }
  }
}
