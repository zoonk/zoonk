import SwiftUI

struct GoalSetupScreen: View {
  let goalId: String

  var body: some View {
    NavigationStack {
      GoalSetupContent(goalID: goalId)
    }
  }
}

/// A screen that comes back shows the step after the last answer saved.
struct GoalSetupContent: View {
  /// Inside the start flow, starting over goes back to its box; opened on its own, the start flow opens.
  var onStartOver: (() -> Void)?

  @State private var goalID: String

  @Environment(OnboardingStore.self) private var onboarding

  init(goalID: String, onStartOver: (() -> Void)? = nil) {
    self.onStartOver = onStartOver
    _goalID = State(initialValue: goalID)
  }

  var body: some View {
    let resource = onboarding.onboarding(goalID: goalID)

    Group {
      switch resource.state {
      case .loaded(let view):
        GoalSteps(view: view, store: onboarding, onStartOver: onStartOver) { goalID = $0 }
          .id(view.goal.id)
      case .failed:
        GoalLoadFailure {
          await resource.refresh()
        }
        .closesTask()
      case .idle, .loading, .empty:
        StepLoading()
          .closesTask()
          .toolbar(removing: .title)
      }
    }
    .navigationTitle(Text("Your plan", tableName: "Onboarding", comment: "Title of a new plan"))
    .toolbarTitleDisplayMode(.inline)
    .loads(resource, refreshable: false)
  }
}

struct GoalLoadFailure: View {
  let retry: () async -> Void

  var body: some View {
    PageLoadFailure {
      Text(
        "We couldn't load your goal", tableName: "Onboarding",
        comment: "A goal's onboarding failed to load")
    } retry: {
      await retry()
    }
  }
}

/// On the background the steps' forms have, so going from one step to the next doesn't flash white.
struct StepLoading: View {
  var body: some View {
    ProgressView()
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.systemBackground))
  }
}

/// The screens Back returns to: placement sits between the questions; the plan isn't one.
private let stepScreens: Set<Components.Schemas.OnboardingStep> = [
  .contentCountry, .purpose, .role, .reason, .target, .targetDate, .followUps, .examChoice, .level,
  .schedule, .buddy, .placement, .addressForm, .work, .tools, .studies, .watch, .listen, .play,
  .read, .activities, .conditions, .learningSupport,
]

extension [Components.Schemas.OnboardingStep] {
  /// Core's `hasOnboardingQuestions`: About you screens are never setup still owed.
  var hasSetupQuestions: Bool {
    setupQuestionsLeft > 0
  }

  /// The setup questions still owed, About you screens left out.
  var setupQuestionsLeft: Int {
    count { $0 != .plan && $0.profileQuestion == nil }
  }
}

/// Where the learner is among the goal's setup questions.
struct SetupProgress: Equatable {
  let step: Int
  let total: Int

  /// Main's `getProfileProgress`: while another question about the learner is still ahead.
  static func showsSkipAll(
    current: Components.Schemas.OnboardingStep, steps: [Components.Schemas.OnboardingStep]
  ) -> Bool {
    current.profileQuestion != nil
      && steps.contains { $0.profileQuestion != nil && $0 != current }
  }
}

extension SetupProgress {
  /// Placement is optional, so it never counts: the total can't jump when a beginner skips it.
  private static let questions = stepScreens.subtracting([.placement])

  /// Core's `QUESTIONS_THAT_ADD_QUESTIONS`: until they're answered, the count could still grow.
  private static let questionsThatAddQuestions: Set<Components.Schemas.OnboardingStep> = [
    .purpose, .reason,
  ]

  /// Nil on a screen that isn't one of the questions, placement included. The About you screens
  /// count as one, so the count keeps its scale, and show it too: one count for the whole setup.
  init?(
    current: Components.Schemas.OnboardingStep, history: [Components.Schemas.OnboardingStep],
    steps: [Components.Schemas.OnboardingStep]
  ) {
    guard !([current] + steps).contains(where: Self.questionsThatAddQuestions.contains)
    else {
      return nil
    }

    self.init(current: current, history: history, steps: steps) { step in
      let counted = step.profileQuestion == nil ? step : .work
      return Self.questions.contains(counted) ? counted : nil
    }
  }

  private init?(
    current: Components.Schemas.OnboardingStep, history: [Components.Schemas.OnboardingStep],
    steps: [Components.Schemas.OnboardingStep],
    counting: (Components.Schemas.OnboardingStep) -> Components.Schemas.OnboardingStep?
  ) {
    guard let current = counting(current) else {
      return nil
    }

    // Each question counts once, where the learner meets it: an earlier one opened again from a
    // later screen keeps its place, and the screen it was opened from is still ahead.
    let ahead = steps.compactMap(counting)
    let behind = history.compactMap(counting).filter { $0 == current || !ahead.contains($0) }

    var seen = Set<Components.Schemas.OnboardingStep>()
    let order = (behind + [current] + ahead).filter { seen.insert($0).inserted }
    self.init(step: (order.firstIndex(of: current) ?? 0) + 1, total: order.count)
  }
}

private struct GoalSteps: View {
  /// The server's latest view: each answer's reply and every read of it.
  let view: GoalOnboarding
  let onStartOver: (() -> Void)?
  /// "Pass an exam" moved a language goal to an exam goal: the steps go on at the new goal.
  let onGoalMoved: (String) -> Void

  /// Read as the goal arrives, not in `body`, which runs on every save, failure and dialog.
  private let planFacts: [PlanFact]
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(WarmUpStore.self) private var warmUps
  @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
  @Environment(\.accessibilitySwitchControlEnabled) private var switchControl
  @State private var flow: GoalSetupFlow
  @State private var scheduleDraft: ScheduleQuestion.Draft?
  @State private var confirmingStartOver = false
  /// Start over's request, cancelled if the screen goes away first, so it never acts after.
  @State private var startingOver = VisitRequest<Bool>()
  @State private var conditionPicks: [String] = []
  /// The screen shown was reached by Back, so it opens on the learner's own answer.
  @State private var cameBack = false
  @State private var reportsSaveProblem = false
  /// An open test's bar: its answers are final, so the bar keeps only ✕, as main's test task does.
  @State private var testTop: TestTop?

  init(
    view: GoalOnboarding,
    store: OnboardingStore,
    onStartOver: (() -> Void)?,
    onGoalMoved: @escaping (String) -> Void
  ) {
    self.view = view
    self.onStartOver = onStartOver
    self.onGoalMoved = onGoalMoved
    _flow = State(
      initialValue: GoalSetupFlow(
        answers: SetupAnswers(
          goalID: view.goal.id, steps: view.steps, history: Self.answeredSteps(view))
      ) { answer, goalID in
        SetupReply(try await store.answer(answer, goalID: goalID))
      })
    planFacts = PlanFact.all(
      of: view.goal, today: GoalDate.today(now: .now, timeZone: view.goal.timezone))
  }

  private var step: Components.Schemas.OnboardingStep {
    flow.answers.current
  }

  /// Follow-ups the server no longer asks aren't a screen to go back to.
  private func returns(to step: Components.Schemas.OnboardingStep) -> Bool {
    step != .followUps || !view.followUps.isEmpty
  }

  private var canGoBack: Bool {
    flow.answers.canGoBack(returns: returns)
  }

  @ViewBuilder private var moreActions: some View {
    Button {
      leave(from: .finishLater)
    } label: {
      Text("Finish later", tableName: "Onboarding")
      Text("Your answers are kept", tableName: "Onboarding", comment: "Under Finish later")
    }
    .disabled(flow.leavingFrom != nil || startingOver.isRunning)

    Group {
      if SetupProgress.showsSkipAll(current: step, steps: stepsAhead) {
        Button {
          answer(["forever": false, "question": "skipProfile"], for: step)
        } label: {
          Text(
            "Skip all", tableName: "AboutYou",
            comment: "Skips the rest of the About you questions")
          Text(
            "Skip the rest of the questions about you", tableName: "AboutYou",
            comment: "Under Skip all")
        }
      }

      if step.profileQuestion != nil {
        Button {
          answer(["forever": true, "question": "skipProfile"], for: step)
        } label: {
          Text(
            "Don't ask me these again", tableName: "AboutYou",
            comment: "Declines every About you question not answered yet")
          Text(
            "You can still answer them anytime in Settings › About you.", tableName: "AboutYou",
            comment: "Under Don't ask me these again")
        }
      }

      Button(role: .destructive) {
        confirmingStartOver = true
      } label: {
        Text(
          "Start over", tableName: "Onboarding",
          comment: "Clears this goal's answers and starts again")
        Text("Clears your answers", tableName: "Onboarding", comment: "Under Start over")
      }
    }
    .disabled(flow.leavingFrom != nil || flow.answers.isWaiting || startingOver.isRunning)
  }

  /// The steps ahead as the learner sees them: those whose answers are on their way are done.
  private var stepsAhead: [Components.Schemas.OnboardingStep] {
    flow.answers.stepsAhead(view.steps)
  }

  private var progress: SetupProgress? {
    SetupProgress(current: step, history: flow.answers.history, steps: stepsAhead)
  }

  var body: some View {
    // The screen's own step: a press that lands after it was replaced answers nothing.
    let shown = step

    Group {
      if flow.answers.waitsForAnswers {
        GateWait(note: note)
      } else {
        StepScreen(
          step: step, view: view, note: note,
          isWaiting: flow.answers.isWaiting,
          // A refused time comes back as sent, over the draft a date change kept.
          scheduleDraft: ScheduleQuestion.Draft(sent: flow.answers.refusedHere?.answer.answer)
            ?? scheduleDraft ?? ScheduleQuestion.Draft(sent: flow.answers.sentHere),
          profile: profile,
          onAnswer: { answer($0, for: shown) },
          onChangeDate: changeDate,
          onPlacementDone: { try await finishPlacement($0, for: shown) },
          onStartLesson: { startLesson($0, for: shown) },
          onPickConditions: { conditionPicks = $0 }
        )
      }
    }
    .disabled(flow.leavingFrom != nil)
    .environment(\.onboardingAside, .planSoFar(planFacts))
    // VoiceOver and Switch Control press for the learner: their presses always count.
    .environment(
      \.setupBarTouches,
      SetupBarTouches { [flow] now in
        !voiceOver && !switchControl && flow.ignoresBarPress(at: now)
      }
    )
    .background(TouchDownRecorder { [flow] in flow.touched() })
    .id(step)
    .navigationBarBackButtonHidden()
    // The dashes or a test's progress take the title's place; without either, no title shows.
    .onPreferenceChange(TestTopKey.self) { testTop = $0 }
    // An open test is a task: ✕, and while a question shows, what it tests over its segments.
    .taskSegmentsBar(testTop?.question?.segments)
    .taskTitle(
      testTop?.question.map { Text(verbatim: $0.title) },
      name: Text("Your plan", tableName: "Onboarding", comment: "Title of a new plan")
    )
    // The dashes or a test question's title take the title's place; without either, none shows.
    .toolbar(
      removing: testTop == nil
        ? (progress == nil ? .title : nil)
        : testTop?.question == nil ? .title : nil
    )
    .taskOptions(
      isShown: step != .plan && testTop == nil && flow.leavingFrom != .finishLater,
      label: Text(
        "More", tableName: "Onboarding", comment: "[other-options] Opens onboarding's menu")
    ) {
      moreActions
    }
    .taskAction(isShown: flow.leavingFrom == .finishLater) {
      BusyButton(isBusy: true, action: {}) {
        Image(systemName: "ellipsis")
          .accessibilityLabel(Text("Finish later", tableName: "Onboarding"))
      }
    }
    .toolbar {
      if canGoBack, step != .plan, testTop == nil {
        ToolbarItem(placement: .navigation) {
          Button(action: back) {
            Label {
              Text("Back", tableName: "Onboarding", comment: "Goes back to the previous question")
            } icon: {
              Image(systemName: "chevron.backward")
            }
          }
          .disabled(flow.leavingFrom != nil || flow.answers.isWaiting)
        }
      }

      if testTop == nil, let progress {
        ToolbarItem(placement: .principal) {
          StepDots(current: progress.step - 1, total: progress.total)
        }
      }

      // As on main, Back takes the ✕'s place once there's a step to go back to; "Finish later" stays in the menu.
      if !canGoBack || step == .plan || testTop != nil || flow.leavingFrom == .close {
        ToolbarItem(placement: .cancellationAction) {
          TestClose(top: testTop, isBusy: flow.leavingFrom == .close) { leave(from: .close) }
            .disabled(flow.leavingFrom == .finishLater)
        }
      }
    }
    .confirmationDialog(
      Text(
        "Start over?", tableName: "Onboarding", comment: "Asks before clearing a goal's answers"),
      isPresented: $confirmingStartOver, titleVisibility: .visible
    ) {
      Button(role: .destructive) {
        startingOver.run { await startOver() }
      } label: {
        Text(
          "Start over", tableName: "Onboarding",
          comment: "Clears this goal's answers and starts again")
      }
    } message: {
      Text(
        "Your answers for this goal are cleared, and you type a goal again.",
        tableName: "Onboarding",
        comment: "What starting over does")
    }
    .onDisappear {
      startingOver.leave()
      flow.cancelLeaving()
    }
    .onChange(of: flow.answers.goalID) { _, goalID in
      onGoalMoved(goalID)
    }
    .feedbackSheet(
      isPresented: $reportsSaveProblem,
      context: FeedbackContext(screen: "answers-save-error", reportType: .saveFailure),
      isReport: true
    )
    .taskThroughPush(id: view.generationId) { await preloadDeck() }
  }

  private func leave(from control: GoalSetupFlow.LeaveControl) {
    flow.leave(from: control) { [router] in router.dismissTask() }
  }

  /// What the bar says of the answers on the screen shown: a save that didn't reach the server,
  /// with the way to send it again, or why this screen's answer wasn't taken.
  private var note: SetupNote? {
    if startingOver.outcome == true {
      return .didntSave
    }

    if let refused = flow.answers.refusedHere {
      return .refused(refused.refusal)
    }

    guard flow.answers.queue.failed else {
      return nil
    }

    return .unsent(
      failures: flow.answers.queue.failures, retry: flow.retry,
      report: { reportsSaveProblem = true })
  }

  /// While the learner answers, so the quiz is there as soon as a wait opens.
  private func preloadDeck() async {
    guard let generationID = view.generationId,
      let deckID = await onboarding.followDeck(generationID: generationID)
    else {
      return
    }

    UsageAnalytics.track(
      .onboardingProgressed(
        .deckReceived(goalID: view.goal.id, onboardingID: view.onboardingID, deckID: deckID),
        at: .now))
    await warmUps.deck(id: deckID).load()
  }

  /// The next screen shows on the same press while the answer saves, unless the answer decides what
  /// follows.
  private func answer(_ input: [String: Any], for step: Components.Schemas.OnboardingStep) {
    startingOver.outcome = nil
    cameBack = false
    flow.answer(
      input, for: step, steps: view.steps, waits: view.decidesWhatFollows.contains(step))
  }

  /// Lesson 1 from an About you screen opens at once; its answer saves on the way, and the
  /// questions not reached yet are asked when the learner comes back.
  private func startLesson(_ input: [String: Any]?, for step: Components.Schemas.OnboardingStep) {
    guard let lesson = view.firstLesson else {
      return
    }

    if let input {
      answer(input, for: step)
    }

    router.open(.lesson(lessonId: lesson.id))
  }

  /// The About you screen on show, with what it opens on.
  private var profile: ProfileStepModel? {
    guard let question = step.profileQuestion,
      let saved = view.profile.questions.first(where: { $0.id == question })
    else {
      return nil
    }

    let memoryEnabled = view.profile.memoryEnabled
    var draft = ProfileDraft(saved, memoryEnabled: memoryEnabled)
    var context = ProfileScreenContext(skipDeclines: true, memoryEnabled: memoryEnabled)

    // Only a question met for the first time takes these: one the learner answered keeps their answer.
    switch question {
    case .work where saved.status == nil && draft.text.isEmpty:
      if let role = currentRole {
        draft.text = role
        context.jobFromEarlierAnswer = true
      }
    case .learningSupport where !cameBack && flow.answers.history.last == .conditions:
      context.prechecked = draft.precheck(for: conditionPicks)
    default:
      break
    }

    return ProfileStepModel(question: saved, draft: draft, context: context)
  }

  /// The goal's current role, never the one a career change aims for.
  private var currentRole: String? {
    struct Details: Decodable {
      let role: String?
    }

    let role = (try? PracticeJSON.recode(view.goal.details, as: Details.self))?.role?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    return role?.isEmpty == false ? String(role?.prefix(80) ?? "") : nil
  }

  /// The test's own answers are saved; the step's answer goes on its way like any other.
  private func finishPlacement(_ attemptId: String?, for step: Components.Schemas.OnboardingStep)
    async throws
  {
    var input: [String: Any] = ["question": "placement"]
    input["attemptId"] = attemptId
    answer(input, for: step)
  }

  private func back() {
    // What the time question kept for a date change is stale once the learner leaves it by Back.
    if step == .schedule {
      scheduleDraft = nil
    }

    startingOver.outcome = nil
    cameBack = true
    flow.back(returns: returns)
  }

  /// Back returns to the time question, and so does the date's answer, after any question it raises.
  private func changeDate(_ draft: ScheduleQuestion.Draft) {
    scheduleDraft = draft
    startingOver.outcome = nil
    cameBack = false
    flow.open(.targetDate)
  }

  private func startOver() async -> Bool? {
    flow.abandon()

    do {
      try await onboarding.startOver(goalIDs: view.goalIds.isEmpty ? [view.goal.id] : view.goalIds)

      // Closed meanwhile: whatever is on screen now isn't this setup's to replace.
      guard !Task.isCancelled else {
        return nil
      }

      if let onStartOver {
        onStartOver()
      } else if case .goalSetup = router.tasks.last {
        // Only the setup that asked is replaced, if it's still the one on screen.
        router.dismissTask()
        router.open(.startGoal())
      }
    } catch is CancellationError {
    } catch {
      return true
    }
    return nil
  }

  /// So Back returns to them after coming back later.
  private static func answeredSteps(_ view: GoalOnboarding) -> [Components.Schemas.OnboardingStep] {
    struct Details: Decodable {
      let answered: [String]?
    }

    let answered =
      (try? PracticeJSON.recode(view.goal.details, as: Details.self))?.answered ?? []

    return answered.compactMap(Components.Schemas.OnboardingStep.init(rawValue:))
      .filter(stepScreens.contains)
  }
}

/// What setup's bar says of an answer on the screen shown: why it was refused, or main's
/// `AnswersSaveError` for answers that didn't reach the server, with the way to send them again.
@MainActor
struct SetupNote {
  private enum Kind {
    case refused(String)
    case unsent(failures: Int, retry: () -> Void, report: () -> Void)
  }

  private let kind: Kind

  static func refused(_ refusal: OnboardingError) -> SetupNote {
    SetupNote(kind: .refused(words(for: refusal)))
  }

  static var didntSave: SetupNote {
    SetupNote(kind: .refused(notSaved))
  }

  static func unsent(failures: Int, retry: @escaping () -> Void, report: @escaping () -> Void)
    -> SetupNote
  {
    SetupNote(kind: .unsent(failures: failures, retry: retry, report: report))
  }

  static var notSaved: String {
    String(
      localized: "That didn't save. Try again.", table: "Onboarding",
      comment: "A change couldn't be saved")
  }

  var barNote: BarNote {
    switch kind {
    case .refused(let words):
      BarNote(words)
    case .unsent(let failures, let retry, let report):
      BarNote {
        PracticeSaveError(failures: failures, onReport: report, retry: retry)
      }
    }
  }

  private static func words(for refusal: OnboardingError) -> String {
    guard case .dayTooShort(let minutes, let goals) = refusal else {
      return notSaved
    }

    return String(
      localized:
        "Choose at least \(planDurationText(minutes: Double(minutes))) a day for your \(goals) goals.",
      table: "Onboarding",
      locale: .appLanguage, comment: "The day's time is shorter than the goals typed together need")
  }
}

/// A screen that reads the server, while the answers before it save; a save that didn't reach
/// the server says so over the bar, with the way to send it again.
private struct GateWait: View {
  let note: SetupNote?

  var body: some View {
    StepLoading()
      .bottomBar(note: note.map(\.barNote)) {}
  }
}

/// What an About you step opens on.
private struct ProfileStepModel {
  let question: ProfileQuestionView
  let draft: ProfileDraft
  let context: ProfileScreenContext
}

private struct StepScreen: View {
  let step: Components.Schemas.OnboardingStep
  let view: GoalOnboarding
  let note: SetupNote?
  /// An answer that decides what follows is saving: its button spins until it's saved.
  let isWaiting: Bool
  let scheduleDraft: ScheduleQuestion.Draft?
  let profile: ProfileStepModel?
  let onAnswer: ([String: Any]) -> Void
  let onChangeDate: (ScheduleQuestion.Draft) -> Void
  let onPlacementDone: (String?) async throws -> Void
  let onStartLesson: ([String: Any]?) -> Void
  let onPickConditions: ([String]) -> Void

  var body: some View {
    if let profile {
      ProfileStep(
        view: view, question: profile.question, context: profile.context, draft: profile.draft,
        onAnswer: onAnswer, onStartLesson: onStartLesson, onPickConditions: onPickConditions
      )
      .onboardingColumn()
      .questionShown(step, of: view)
      .sendsAnswer(isSaving: isWaiting, note: note)
    } else {
      screen
    }
  }

  @ViewBuilder private var screen: some View {
    switch step {
    case .placement:
      Group {
        if view.goal.kind == .language, let targetLanguage = view.goal.targetLanguage {
          LevelTestFlow(
            goalID: view.goal.id, targetLanguage: targetLanguage, testOutLevel: nil,
            opening: view.testStep?.mode == .direct ? .start : .read,
            appLanguage: view.goal.language, firstLesson: view.firstLesson?.title,
            onFirstLesson: { try await onPlacementDone(nil) },
            onOnboardingDone: onPlacementDone
          ) {
            try await onPlacementDone(nil)
          }
        } else if view.goal.kind == .exam {
          FocusTestFlow(
            goalID: view.goal.id, subject: subject, host: .onboarding, onboarding: view,
            startsTest: view.testStep?.mode == .direct,
            onDone: { try await onPlacementDone(nil) })
        } else {
          PlacementStep(view: view, subject: subject, onDone: onPlacementDone)
        }
      }
      .questionShown(step, of: view)
    case .plan:
      PlanStep(view: view, placement: .setup)
    case .schedule:
      ScheduleQuestion(
        view: view, draft: scheduleDraft, onAnswer: onAnswer, onChangeDate: onChangeDate
      )
      .sendsAnswer(isSaving: isWaiting, note: note)
    default:
      QuestionStep(step: step, view: view, subject: subject, onAnswer: onAnswer)
        .onboardingColumn()
        .questionShown(step, of: view)
        .sendsAnswer(isSaving: isWaiting, note: note)
    }
  }

  private var subject: String {
    struct Details: Decodable {
      let subject: String?
    }

    // Written to sit mid-sentence ("inglês"); the chip starts a line, so it starts with a capital.
    guard
      let subject = (try? PracticeJSON.recode(view.goal.details, as: Details.self))?.subject,
      !subject.trimmingCharacters(in: .whitespaces).isEmpty
    else { return view.goal.displayName }
    return subject.prefix(1).uppercased(with: .current) + subject.dropFirst()
  }
}

extension View {
  /// Main's `OnboardingQuestionShown`: a question the learner sees, each time it comes on screen.
  func questionShown(_ step: Components.Schemas.OnboardingStep, of view: GoalOnboarding)
    -> some View
  {
    onAppear {
      UsageAnalytics.track(
        .onboardingProgressed(
          .questionShown(
            goalID: view.goal.id, onboardingID: view.onboardingID, question: step.rawValue),
          at: .now))
    }
  }
}
