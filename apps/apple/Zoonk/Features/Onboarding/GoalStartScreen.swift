import SwiftUI

/// A guest with one goal needs an account to start another goal.
struct GoalStartScreen: View {
  /// Words a link or another screen filled in; the learner sends them.
  var goal: String?
  /// A goal typed before and not confirmed yet, opened where it was left.
  var draftID: String?

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(SessionStore.self) private var session
  @Environment(SettingsStore.self) private var settings

  var body: some View {
    GoalStartFlow(
      sentGoal: onboarding.sentGoal, prefill: goal, draftID: draftID, needsAccount: needsAccount,
      limit: settings.allowance.value?.goalStartLimit,
      coveredBy: settings.allowance.value?.coveredBy
    )
    .loads(settings.allowance, refreshable: false)
  }

  private var needsAccount: Bool? {
    guard let summary = learner.summary.value else {
      return session.state.isSignedOut ? false : nil
    }

    return summary.identity.isAnonymous && !summary.followedGoals.isEmpty
  }
}

extension PlanAllowance {
  /// Said before the learner types, checked in core's order; creating a goal checks it again.
  var goalStartLimit: GoalLimitReason? {
    let reached: (period: String, resource: String, availableAt: Date?)? =
      if newGoalsMonthly.isReached {
        ("rolling30Days", "goal", newGoalsMonthly.availableAt)
      } else if activeGoals.isReached {
        ("total", "activeGoals", nil)
      } else if newGoalsTotal.isReached {
        ("total", "goal", nil)
      } else if newGoalsToday.isReached {
        ("day", "goal", nil)
      } else {
        nil
      }

    return reached.map {
      GoalLimitReason(
        OnboardingLimit(
          period: $0.period, resource: $0.resource, tier: tier.rawValue,
          availableAt: $0.availableAt?.ISO8601Format()))
    }
  }
}

/// Main's `GuestGoalGate`: Today, quiet, over the free account, the main action.
private struct GuestGoalGate: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    ZoonkList {
      OutcomeHeader(
        systemImage: "person.crop.circle.badge.plus",
        title: Text(
          "Create a free account to start another goal", tableName: "Onboarding",
          comment: "Title when a guest with a goal opens the start flow"),
        description: Text(
          "Without an account, you can follow one goal. Your plan and progress come with you.",
          tableName: "Onboarding", comment: "Why a guest needs an account to start another goal"))
    }
    .bottomBar {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text("Today", tableName: "Onboarding", comment: "Leaves the start flow for Today")
      }
      .quietAction()

      Button {
        router.present(.signIn)
      } label: {
        Text(
          "Create a free account", tableName: "Onboarding",
          comment: "Opens sign-up; a guest's plan and progress come with them")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
    .onboardingColumn()
  }
}

private enum StartPage: Hashable {
  case draft
  /// An earlier question of the shown draft, opened again by Back, with the answer given.
  case answered(Int)
  /// What to do with material sent with no words.
  case intent
  /// With the words a learner sent with their material, asked first.
  case questions(ask: String?)
}

private enum DraftState {
  case sending(String)
  case draft(id: String, sentHere: Bool)
}

private struct GoalStartFlow: View {
  let limit: GoalLimitReason?
  let coveredBy: String?
  let accountGate: Bool?
  @State private var needsAccount: Bool?

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @State private var path: [StartPage] = []
  /// The goal's setup opens on every question: the learner chose to tailor the plan first.
  @State private var tailors = false
  @State private var overviews = false
  @State private var words: String
  @State private var error: GoalError?
  @State private var draft: DraftState?
  @State private var goalID: String?
  @State private var visit = DraftVisit()
  @State private var sending: Task<Void, Never>?
  @State private var answering = VisitRequest<ClarificationOutcome>()
  /// Each sending of the goal's words, which joins its events before the goal exists.
  @State private var attemptID: String?
  @State private var composer: MaterialComposer
  @State private var restoresMaterial: Bool
  @State private var saved: StartMaterialDraft?

  init(
    sentGoal: SentGoal?, prefill: String?, draftID: String?, needsAccount: Bool?,
    limit: GoalLimitReason?, coveredBy: String?
  ) {
    self.limit = limit
    self.coveredBy = coveredBy
    accountGate = needsAccount
    _needsAccount = State(initialValue: needsAccount)
    _words = State(initialValue: sentGoal?.words ?? prefill ?? "")
    _restoresMaterial = State(initialValue: sentGoal == nil && prefill == nil && draftID == nil)
    _composer = State(initialValue: MaterialComposer(items: sentGoal?.material ?? []))

    switch sentGoal?.isHeld == true ? nil : sentGoal?.start {
    case .goal(let goal):
      _draft = State(initialValue: .sending(goal))
      _path = State(initialValue: [.draft])
    case .choose:
      _path = State(initialValue: [.intent])
    case .questions:
      _path = State(initialValue: [.questions(ask: nil)])
    case nil:
      if let draftID {
        _draft = State(initialValue: .draft(id: draftID, sentHere: false))
        _path = State(initialValue: [.draft])
      }
    }
  }

  var body: some View {
    if saved?.isCurrent != false {
      content
        .onChange(of: accountGate) { _, accountGate in
          needsAccount = StartAccountGate.shown(needsAccount, reading: accountGate)
        }
        .onChange(of: opensSavedMaterial, initial: true) { _, opens in
          if opens, saved == nil {
            saved = onboarding.startMaterial()
          }
        }
        .loads(saved.map { opensSavedMaterial ? [$0.read] : [] } ?? [], refreshable: false)
        .onChange(of: saved?.read.value) { _, material in
          guard let saved, material != nil, opensSavedMaterial else { return }
          restoresMaterial = false
          composer.restore(saved)
        }
        .safeAreaInset(edge: .top, spacing: 0) {
          if saved?.failed == true {
            FailureLine(
              message: LocalizedStringResource(
                "We couldn’t save your material.", table: "Onboarding",
                comment: "The material is still in this box but couldn't be saved for another visit"
              )
            )
            .padding()
          }
        }
    }
  }

  /// Resolve an empty Start before it takes input. A guest returning from sign-in may
  /// already have words and material in the box.
  private var opensSavedMaterial: Bool {
    restoresMaterial && needsAccount == false && learner.canAttachMaterial && limitGate == nil
      && path.isEmpty && words.isEmpty && composer.items.isEmpty
  }

  @ViewBuilder private var content: some View {
    if let goalID {
      NavigationStack {
        GoalSetupContent(
          goalID: goalID, tailor: tailors, overview: overviews, backToCard: backToCard
        ) {
          visit.confirmation = nil
          self.goalID = nil
          needsAccount = false
          words = ""
          composer.clear()
          composer.returnedToStart()
          draft = nil
          path = []
        }
      }
    } else if needsAccount == true {
      guestStart
    } else if needsAccount == nil || opensSavedMaterial {
      NavigationStack {
        Group {
          if opensSavedMaterial, let saved, case .failed = saved.read.state {
            PageLoadFailure {
              Text(
                "We couldn’t load your material.", tableName: "Onboarding",
                comment: "The material saved on Start couldn't be loaded")
            } retry: {
              await saved.read.refresh()
            }
          } else if case .failed = learner.summary.state {
            GoalLoadFailure { await learner.summary.refresh() }
          } else {
            StepLoading()
          }
        }
        .closesTask()
        .barName(title)
      }
    } else {
      NavigationStack(path: $path) {
        ZoonkList {
          if let gate = limitGate {
            StepHeader(title: gate.title, description: gate.line)
              .announcesAlert(gate.said)

            if let goals = learner.summary.value?.activeFollowedGoals {
              Section {
                GoalSlots(goals: goals, waitingName: nil, label: GoalSlots.newGoal)
              }
            }
          } else {
            StepHeader(
              title: Text(
                "What do you want to learn?", tableName: "Onboarding",
                comment: "Title of the start page, over the goal box"))

            GoalEntrySections(
              words: $words, sendsFromBar: true, error: error, composer: composer,
              coveredBy: coveredBy, onSubmit: submit)

            if composer.items.isEmpty {
              GoalExamples(isDisabled: composer.isSending) { example in
                words = example
                submit(example)
              }
            }
          }
        }
        .bottomBar {
          if limitGate != nil {
            GoalLimitActions(limit: .activeGoals)
          } else {
            GoalEntrySubmit(
              words: words, composer: composer, continues: true, onSubmit: submit)
          }
        }
        .onboardingColumn()
        .closesTask()
        .barName(title)
        .navigationDestination(for: StartPage.self) { page in
          Group {
            switch page {
            case .draft:
              draftPage
            case .answered(let turn):
              answeredPage(turn)
            case .intent:
              MaterialIntentView(composer: composer, onPick: pick)
            case .questions(let ask):
              MaterialQuestionsView(
                sources: composer.items.compactMap(\.source), firstQuestion: ask, words: $words)
            }
          }
          .onboardingColumn()
          // As on main, a page over the box has one way out: Back.
          .barName(title)
        }
      }
      // Today's box sent the words with the tap that opened this screen.
      .task {
        if onboarding.takeSentGoal() != nil, case .sending(let goal) = draft {
          send(goal)
        }
      }
      .onChange(of: path) { previous, path in
        // A refused answer belongs to the question it answered.
        if !answering.isRunning {
          answering.outcome = nil
        }

        // A page over the entry ends its visit: how adding material went is gone, and an addition
        // still out says nothing when it lands. What was typed and pasted stays.
        if previous.isEmpty, !path.isEmpty {
          composer.leave()
        }

        // Back from the draft: its words and material wait in the box, and nothing still being sent
        // shows up.
        if path.isEmpty, goalID == nil {
          sending?.cancel()
          answering.leave()

          if let shown = shownDraft {
            edit(SentGoal(draft: shown, keeping: composer.items))
          }

          draft = nil
          composer.returnedToStart()
        }
      }
      // Words sent with material that turn out to be a question are asked about the material,
      // once, from this send: a rewrite's words too.
      .onChange(of: shownDraft?.materialQuestion) { _, ask in
        guard let ask, case .draft(let id, sentHere: true) = draft else {
          return
        }

        draft = .draft(id: id, sentHere: false)
        path = [.questions(ask: ask)]
      }
      // Back from a question opens the one before it, so a draft opened with answers given
      // has them under its page.
      .onChange(of: shownDraft.map(questionsBehind), initial: true) { _, behind in
        guard let behind, !behind.isEmpty, path == [.draft] else { return }
        var instantly = Transaction()
        instantly.disablesAnimations = true
        withTransaction(instantly) { path = behind + [.draft] }
      }
      .onDisappear {
        composer.leave()
        sending?.cancel()
        answering.leave()
      }
    }
  }

  private var guestStart: some View {
    NavigationStack {
      GuestGoalGate()
        .closesTask()
        .barName(title)
    }
  }

  /// Main's: at the goals studied at once, the screen is only the gate, with no box to type in. A
  /// month's new goals used up shows after a try.
  private var limitGate: GoalLimitGate? {
    visit.confirmation == nil && limit == .activeGoals ? GoalLimitGate(limit, at: .now) : nil
  }

  private var title: Text {
    Text(
      "Start with your goal", tableName: "Onboarding",
      comment: "Names the start flow's screens, whose own titles head them")
  }

  private func backToCard(_ view: GoalOnboarding) -> (() -> Void)? {
    guard let confirmation = visit.confirmation, confirmation.goals.first == view.goal.id,
      confirmation.matches(view)
    else { return nil }

    return {
      draft = .draft(id: confirmation.draft.id, sentHere: false)
      path = [.draft]
      goalID = nil
    }
  }

  private var shownDraft: OnboardingDraft? {
    guard case .draft(let id, _) = draft else {
      return nil
    }

    return visit.confirmation?.draft ?? onboarding.draft(id: id).value
  }

  @ViewBuilder
  private var draftPage: some View {
    switch draft {
    case .sending(let goal):
      UnderstandingWaitView(goal: goal, generationID: nil, attemptID: attemptID) { true }
    case .draft(let id, let sentHere):
      DraftView(
        card: onboarding.draft(id: id),
        // A question sent with material is asked about the material instead of opening an
        // explanation by itself.
        sentHere: sentHere && onboarding.draft(id: id).value?.materialQuestion == nil,
        onRewrite: rewrite,
        onBack: { path = [] },
        onGoal: open, visit: visit, answering: answering,
        onAnswer: { answer($0, turn: nil) })
    case nil:
      EmptyView()
    }
  }

  /// The questions a draft asked before the one it shows, or before the one it's still reading: one
  /// page each, so Back opens them in turn. A confirmed card's answers stay as they are.
  private func questionsBehind(_ draft: OnboardingDraft) -> [StartPage] {
    guard visit.confirmation == nil, draft.goalId == nil,
      draft.status == .understood || draft.status == .understanding
    else {
      return []
    }

    return (draft.clarifications ?? []).indices.map(StartPage.answered)
  }

  @ViewBuilder
  private func answeredPage(_ turn: Int) -> some View {
    if let shown = shownDraft, let asked = shown.clarifications, asked.indices.contains(turn) {
      let asked = asked[turn]

      ClarificationQuestion(
        question: asked.question, choices: asked.choices, initial: asked.answer,
        error: answering.outcome?.error
      ) { answer($0, turn: turn) }
      .environment(\.isSavingAnswer, answering.isRunning)
      .holdsBack(answering.isRunning)
      .id("\(shown.id):\(turn)")
    }
  }

  /// Main's `clarify`: the same answer to an earlier question goes on to the next one; any other
  /// is sent, and the server reads the goal again from that question on. `turn` is nil for the
  /// question the draft asks now.
  private func answer(_ answer: String, turn: Int?) {
    guard let shown = shownDraft, !answering.isRunning else { return }
    let asked = shown.clarifications ?? []

    if let turn, asked.indices.contains(turn), asked[turn].answer == answer {
      answering.leave()
      path.append(turn + 1 < asked.count ? .answered(turn + 1) : .draft)
      return
    }

    let attempt = UUID().uuidString.lowercased()
    attemptID = attempt
    UsageAnalytics.track(.goalTyped(hasAttachment: false, attemptID: attempt, submittedAt: .now))
    let sent = Components.Schemas.GoalClarificationAnswer(
      answer: answer, draftId: shown.id, turn: turn)

    answering.run {
      do {
        let id = try await onboarding.understand(
          goal: shown.prompt, material: SentMaterial(), answering: sent)
        UsageAnalytics.track(
          .onboardingProgressed(.attemptLinked(attemptID: attempt, onboardingID: id), at: .now))
        return .answered(draftID: id)
      } catch is CancellationError {
        return nil
      } catch {
        return .refused(GoalError.starting(error))
      }
    } then: { outcome in
      guard case .answered(let id) = outcome else { return }
      answering.leave()
      draft = .draft(id: id, sentHere: true)
      let next = (onboarding.draft(id: id).value.map(questionsBehind) ?? []) + [.draft]

      // The next question slides in over the one answered; a reading still on its way takes the
      // answered question's place, as main's does.
      if next.count > path.count, next.starts(with: path.dropLast()) {
        path = next
      } else {
        var instantly = Transaction()
        instantly.disablesAnimations = true
        withTransaction(instantly) { path = next }
      }
    }
  }

  /// The goal made from the overview opens its setup, and over it lesson 1 when the press asked
  /// for it written.
  private func open(_ goalID: String, _ opens: GoalOpens) {
    tailors = opens == .setup(tailor: true)
    overviews = opens == .overview
    self.goalID = goalID

    if case .lesson(let lessonID) = opens {
      router.open(.lesson(lessonId: lessonID, goalId: goalID))
    }
  }

  private func submit(_ typed: String) {
    let goal = SentGoal(words: typed, material: composer.items)

    switch goal.start {
    case .choose:
      path = [.intent]
    case .questions:
      path = [.questions(ask: nil)]
    case .goal(let words):
      send(words)
    }
  }

  /// One tap on "What do you want to do?" goes on with the material.
  private func pick(_ picked: MaterialIntent) {
    switch SentGoal(words: "", material: composer.items, intent: picked).start {
    case .questions:
      composer.handedOff()
      path.append(.questions(ask: nil))
    case .goal(let goal):
      send(goal, intent: picked)
    case .choose:
      break
    }
  }

  private func edit(_ goal: SentGoal) {
    words = goal.words
    composer.items = goal.material
  }

  private func forgetUncertainCard(_ confirmation: DraftVisit.Confirmation?) {
    guard let confirmation, confirmation.goals.ids == visit.confirmation?.goals.ids else { return }
    onboarding.draft(id: confirmation.draft.id).invalidate(rereadsWhileShown: false)
    visit.confirmation = nil
  }

  /// A new reading has none of the old draft's answers, so Back from it goes to the box.
  private func rewrite(_ revision: DraftRevision) {
    guard let shown = shownDraft else { return }
    let goal = SentGoal(draft: shown, keeping: composer.items, revision: revision)
    edit(goal)
    var instantly = Transaction()
    instantly.disablesAnimations = true
    withTransaction(instantly) { path = [.draft] }
    send(goal.words, intent: goal.intent)
  }

  private func send(_ goal: String, intent: MaterialIntent? = nil) {
    let sent = SentGoal(words: goal, material: composer.items, intent: intent).sentMaterial
    let attempt = UUID().uuidString.lowercased()
    attemptID = attempt
    UsageAnalytics.track(
      .goalTyped(hasAttachment: !composer.items.isEmpty, attemptID: attempt, submittedAt: .now))
    sending?.cancel()
    error = nil
    draft = .sending(goal)

    // From "What do you want to do?" too: Back from the draft goes to the box.
    if path.isEmpty || path == [.intent] {
      path = [.draft]
    }

    if let confirmed = visit.confirmation?.draft, goal == confirmed.prompt,
      (sent.sourceIDs ?? []) == confirmed.sources.map(\.id),
      sent.intent == nil || sent.intent?.rawValue == confirmed.materialIntent?.rawValue
    {
      composer.handedOff()
      draft = .draft(id: confirmed.id, sentHere: false)
      return
    }

    sending = Task {
      let confirmation = visit.confirmation
      do {
        let replacement = confirmation.map {
          Components.Schemas.SetupReplacement(draftId: $0.draft.id, goalIds: $0.goals.ids)
        }
        try Task.checkCancellation()
        let id = try await onboarding.understand(goal: goal, material: sent, replacing: replacement)
        if let replacement, visit.confirmation?.draft.id == replacement.draftId {
          visit.confirmation = nil
        }
        // A late reply still links an attempt the learner left.
        UsageAnalytics.track(
          .onboardingProgressed(.attemptLinked(attemptID: attempt, onboardingID: id), at: .now))

        guard !Task.isCancelled else {
          return
        }

        composer.handedOff()
        draft = .draft(id: id, sentHere: true)
      } catch is CancellationError {
        forgetUncertainCard(confirmation)
        // The session changed meanwhile.
        if !Task.isCancelled {
          path = []
        }
      } catch OnboardingError.materialUnavailable(let ids) {
        guard !Task.isCancelled else {
          return
        }

        // Back at the box with the words, the choice and the material still there to send.
        composer.items = composer.items.marking(unavailable: ids)
        path = []
      } catch let refusal as OnboardingError where refusal.isAnswer && confirmation != nil {
        guard !Task.isCancelled, let confirmation else { return }
        visit.editError = GoalError.starting(refusal)
        draft = .draft(id: confirmation.draft.id, sentHere: false)
      } catch {
        forgetUncertainCard(confirmation)
        guard !Task.isCancelled else {
          return
        }

        self.error = GoalError.starting(error)
        path = []
      }
    }
  }
}

struct DraftView: View {
  let card: Resource<OnboardingDraft>
  let sentHere: Bool
  let onRewrite: (DraftRevision) -> Void
  let onBack: () -> Void
  let onGoal: (String, GoalOpens) -> Void
  var visit = DraftVisit()
  var answering = VisitRequest<ClarificationOutcome>()
  var onAnswer: (String) -> Void = { _ in }

  @Environment(OnboardingStore.self) private var onboarding
  @State private var retryError: GoalError?
  @State private var isRetrying = false
  /// The visit's: one owner whatever the draft's read, so a read while its goal is made keeps Back
  /// waiting and the answer shows on the card the learner sees.
  @State private var creation = DraftCreation()

  var body: some View {
    Group {
      // One card for a draft read or being read again, its controls waiting while it is; a read
      // that fails offers to read it again.
      switch visit.confirmation.map({ LoadState.loaded($0.draft) }) ?? card.freshState {
      case .loaded,
        .loading where card.value != nil:
        (visit.confirmation?.draft ?? card.value).map(page)
      case .failed:
        GoalLoadFailure {
          await card.refresh()
        }
      case .idle, .loading, .empty:
        PageLoading()
      }
    }
    .disabled(visit.isReleasing)
    .holdsBack(!creation.canLeave || visit.isReleasing || answering.isRunning)
    // One saved as a goal meanwhile goes on with that goal's setup.
    .onChange(
      of: visit.confirmation == nil && creation.canLeave ? card.freshValue?.goalId : nil,
      initial: true
    ) {
      _, goalID in
      if let goalID {
        onGoal(goalID, .setup(tailor: false))
      }
    }
    .onDisappear { creation.leave(card) }
    .loads(visit.confirmation == nil ? [card] : [], refreshable: false)
  }

  @ViewBuilder
  private func page(_ draft: OnboardingDraft) -> some View {
    switch draft.status {
    case .unrecognized: EmptyView()
    case .understanding:
      UnderstandingWaitView(
        goal: draft.prompt, generationID: draft.generationId, onboardingID: draft.id,
        readResult: reload)
    case .failed:
      failed(draft)
    case .understood:
      ReadDraftView(
        card: card, visit: visit, draft: draft, creation: creation, sentHere: sentHere,
        onRewrite: onRewrite, answering: answering, onAnswer: onAnswer,
        onBack: onBack, onCreated: onGoal)
    }
  }

  /// Starting it again is new work, so it waits for the learner's tap.
  private func failed(_ draft: OnboardingDraft) -> some View {
    ZoonkList {
      LearnerBubble(words: draft.prompt)
        .listRowSeparator(.hidden)

      StepHeader(
        title: Text(
          "Understanding your goal", tableName: "Onboarding",
          comment: "Title while a typed goal is read"),
        description: nil)

      GenerationFailureSection(
        failure: .generation, isActing: isRetrying,
        act: retryError?.needsAccount == true ? nil : { Task { await retry(draft.id) } })

      if let retryError {
        GoalErrorSection(error: retryError)
      }
    }
  }

  private func retry(_ id: String) async {
    isRetrying = true
    retryError = nil
    defer { isRetrying = false }

    do {
      try await onboarding.readAgain(id: id)
    } catch is CancellationError {
    } catch {
      retryError = GoalError.starting(error)
    }
  }

  /// A run that ended before the draft was saved reads it again a moment later.
  private func reload() async -> Bool {
    for attempt in 0..<5 {
      await card.refresh()

      if let status = card.value?.status, status != .understanding {
        return true
      }

      do {
        try await Task.sleep(for: .seconds(attempt + 1))
      } catch {
        return true
      }
    }

    return false
  }
}

private struct UnderstandingWaitView: View {
  let goal: String
  /// The run reading them; nil right after sending, before the draft exists.
  let generationID: String?
  var attemptID: String?
  var onboardingID: String?
  let readResult: () async -> Bool

  var body: some View {
    GenerationWaitView(
      title: LocalizedStringResource(
        "Understanding your goal", table: "Onboarding",
        comment: "Title while a typed goal is read"),
      generationID: generationID,
      kind: .understanding,
      readResult: readResult,
      leading: {
        LearnerBubble(words: goal)
          .listRowSeparator(.hidden)
      }
    )
    .measuresWait(
      surface: "understanding", contentKind: "curriculum", attemptID: attemptID,
      onboardingID: onboardingID)
  }
}

extension View {
  /// The ✕ that leaves a task screen; what was answered so far is kept.
  func closesTask() -> some View {
    modifier(CloseTaskButton())
  }
}

/// Closes the task through the router: inside a pushed page, `dismiss` would only pop the page.
private struct CloseTaskButton: ViewModifier {
  @Environment(AppRouter.self) private var router

  func body(content: Content) -> some View {
    content.taskClose {
      Button(role: .close) {
        router.dismissTask()
      }
      .leavesOnEscape()
    }
  }
}
