import SwiftUI

struct GoalSetupScreen: View {
  let goalId: String
  var tailor = false

  var body: some View {
    NavigationStack {
      GoalSetupContent(goalID: goalId, tailor: tailor)
    }
  }
}

/// A screen that comes back shows the step after the last answer saved.
struct GoalSetupContent: View {
  /// Inside the start flow, starting over goes back to its box; opened on its own, the start flow opens.
  var onStartOver: (() -> Void)?
  let backToCard: ((GoalOnboarding) -> (() -> Void)?)?
  /// Opened right after the goal was made, its overview still to show.
  let overview: Bool
  @State private var tailor: Bool
  @State private var goalID: String

  @Environment(OnboardingStore.self) private var onboarding
  @Environment(AppRouter.self) private var router
  /// Whether the first read was checked for a plan already revealed.
  @State private var checkedReveal = false
  /// The read as this opening found it: what a past opening left says nothing of lesson 1 or the
  /// plan now, and the screen decides from its first read what was ready as it opened.
  @State private var opened: (key: String, revision: Int)?

  init(
    goalID: String, tailor: Bool = false, overview: Bool = false,
    backToCard: ((GoalOnboarding) -> (() -> Void)?)? = nil,
    onStartOver: (() -> Void)? = nil
  ) {
    self.backToCard = backToCard
    self.overview = overview
    self.onStartOver = onStartOver
    _tailor = State(initialValue: tailor)
    _goalID = State(initialValue: goalID)
  }

  var body: some View {
    let resource = onboarding.onboarding(goalID: goalID, tailor: tailor)
    let opening = "\(goalID)|\(tailor)"
    let isRead =
      opened.map {
        $0.key == opening && ($0.revision != resource.revision || resource.lastReadFailed)
      }
      ?? false

    Group {
      switch resource.state {
      case .loaded(let view) where isRead:
        GoalSteps(
          view: view, store: onboarding, tailor: tailor, overview: overview,
          onStartOver: onStartOver, onBackToCard: backToCard?(view)
        ) { goalID = $0 }
        .id("\(view.goal.id)|\(tailor)")
      case .failed:
        GoalLoadFailure {
          await resource.refresh()
        }
        .closesTask()
      case .idle, .loading, .empty, .loaded:
        StepLoading()
          .closesTask()
          .toolbar(removing: .title)
      }
    }
    .navigationTitle(Text("Your plan", tableName: "Onboarding", comment: "Title of a new plan"))
    .toolbarTitleDisplayMode(.inline)
    // Only the first read decides, so the reveal's own Start, which marks it revealed, stays put.
    .onChange(of: isRead ? resource.value?.goal.id : nil, initial: true) {
      guard !checkedReveal, isRead, let view = resource.value else { return }
      checkedReveal = true

      if view.livesOnToday(tailor: tailor) {
        router.dismissTask()
        router.showRoot(of: .today)
      }
    }
    .onChange(of: opening, initial: true) {
      opened = (opening, resource.revision)
    }
    .loads(resource, refreshable: false)
  }
}

struct GoalLoadFailure: View {
  let retry: () async -> Void

  var body: some View {
    PageLoadFailure {
      Text(
        "We couldn’t load your goal", tableName: "Onboarding",
        comment: "A goal's onboarding failed to load")
    } retry: {
      await retry()
    }
  }
}

/// On the background the steps' forms have, so going from one step to the next doesn't flash white.
struct StepLoading: View {
  var body: some View {
    PageLoading()
      .background(Color(.systemBackground))
  }
}

/// The screens Back returns to: placement sits between the questions; the plan isn't one.
private let stepScreens: Set<Components.Schemas.PathOnboardingStep> = [
  .contentCountry, .purpose, .role, .reason, .target, .targetDate, .followUps, .examChoice, .level,
  .buddy, .placement, .addressForm, .work, .tools, .studies, .watch, .listen, .play,
  .read, .activities, .conditions, .learningSupport,
]

/// Where the learner is among the goal's setup questions.
struct SetupProgress: Equatable {
  let step: Int
  let total: Int

  /// Main's `getProfileProgress`: while another question about the learner is still ahead.
  static func showsSkipAll(
    current: Components.Schemas.PathOnboardingStep, steps: [Components.Schemas.PathOnboardingStep]
  ) -> Bool {
    current.profileQuestion != nil
      && steps.contains { $0.profileQuestion != nil && $0 != current }
  }
}

extension SetupProgress {
  /// Placement is optional, so it never counts: the total can't jump when a beginner skips it. The
  /// plan the questions lead to is the last dash.
  private static let questions = stepScreens.subtracting([.placement]).union([.plan])

  /// Nil on a screen that isn't one of the questions, placement included. The About you screens
  /// count as one, so the count keeps its scale, and show it too: one count for the whole setup. A
  /// question an answer adds gets its dash once it's ahead.
  init?(
    current: Components.Schemas.PathOnboardingStep,
    history: [Components.Schemas.PathOnboardingStep],
    steps: [Components.Schemas.PathOnboardingStep],
    followUpCount: Int, followUpIndex: Int
  ) {
    func counting(_ step: Components.Schemas.PathOnboardingStep) -> Components.Schemas
      .PathOnboardingStep?
    {
      let counted = step.profileQuestion == nil ? step : .work
      return Self.questions.contains(counted) ? counted : nil
    }

    guard let current = counting(current) else {
      return nil
    }

    // Each question counts once, where the learner meets it: an earlier one opened again from a
    // later screen keeps its place, and the screen it was opened from is still ahead.
    let ahead = steps.compactMap(counting)
    let behind = history.compactMap(counting).filter { $0 == current || !ahead.contains($0) }

    var seen = Set<Components.Schemas.PathOnboardingStep>()
    let order = (behind + [current] + ahead).filter { seen.insert($0).inserted }
    guard let index = order.firstIndex(of: current) else { return nil }
    guard let followUps = order.firstIndex(of: .followUps), followUpCount > 1 else {
      self.init(step: index + 1, total: order.count)
      return
    }
    let extra = followUpCount - 1
    let offset = index == followUps ? followUpIndex : (index > followUps ? extra : 0)
    self.init(step: index + offset + 1, total: order.count + extra)
  }
}

private struct GoalSteps: View {
  /// The server's latest view: each answer's reply and every read of it.
  let view: GoalOnboarding
  /// The learner chose to tailor the plan: every question, with its dashes.
  let tailor: Bool
  let overview: Bool
  let onStartOver: (() -> Void)?
  let onBackToCard: (() -> Void)?
  /// "Pass an exam" moved a language goal to an exam goal: the steps go on at the new goal.
  let onGoalMoved: (String) -> Void

  /// Read as the goal arrives, not in `body`, which runs on every save, failure and dialog.
  private let planFacts: [PlanFact]
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
  @Environment(\.accessibilitySwitchControlEnabled) private var switchControl
  @State private var flow: GoalSetupFlow
  @State private var confirmingStartOver = false
  /// Start over's request, cancelled if the screen goes away first, so it never acts after.
  @State private var startingOver = VisitRequest<Bool>()
  @State private var conditionPicks: [String] = []
  /// What the learner sent from each About you question this visit, saved or not, so Back reopens
  /// it as they left it while the server still shows the older answer.
  @State private var sentDrafts: [ProfileQuestion: ProfileDraft] = [:]
  /// The screen shown was reached by Back, so it opens on the learner's own answer.
  @State private var cameBack = false
  @State private var reportsSaveProblem = false
  /// An open test's bar: its answers are final, so the bar keeps only ✕, as main's test task does.
  @State private var testTop: TestTop?
  /// What this visit asked before the goal could be planned.
  @State private var askedRequired: Set<Components.Schemas.PathOnboardingStep> = []
  /// The learner chose Personalize on the overview this visit, so its questions follow.
  @State private var personalizes = false
  /// The overview's press on its way: Personalize, or lesson 1 first.
  @State private var overviewPress: OverviewPress?
  /// The learner chose to answer About you on its intro this visit.
  @State private var answersAboutYou = false

  init(
    view: GoalOnboarding,
    store: OnboardingStore,
    tailor: Bool,
    overview: Bool,
    onStartOver: (() -> Void)?,
    onBackToCard: (() -> Void)?,
    onGoalMoved: @escaping (String) -> Void
  ) {
    self.view = view
    self.tailor = tailor
    self.overview = overview
    self.onStartOver = onStartOver
    self.onBackToCard = onBackToCard
    self.onGoalMoved = onGoalMoved
    _flow = State(
      initialValue: GoalSetupFlow(
        answers: SetupAnswers(
          goalID: view.goal.id, steps: view.steps, history: Self.answeredSteps(view))
      ) { answer, goalID in
        SetupReply(try await store.answer(answer, goalID: goalID, tailor: tailor))
      })
    planFacts = PlanFact.all(
      of: view.goal, today: GoalDate.today(now: .now, timeZone: view.goal.timezone))
  }

  private var step: Components.Schemas.PathOnboardingStep {
    flow.answers.current
  }

  /// Follow-ups the server no longer asks aren't a screen to go back to.
  private func returns(to step: Components.Schemas.PathOnboardingStep) -> Bool {
    step != .followUps || !view.followUps.isEmpty
  }

  /// The wait for lesson 1 and the plan closes with ✕: the questions are behind the learner.
  private var canGoBack: Bool {
    step != .plan && (hasPreviousQuestion || onBackToCard != nil)
  }

  /// The buddy and what the goal can't be planned without: Back only, no menu, no Skip.
  private var isRequiredScreen: Bool {
    !showsOverview && (step == .buddy || isRequired(step))
  }

  private var hasPreviousQuestion: Bool {
    (step == .followUps && flow.followUpIndex > 0) || flow.answers.canGoBack(returns: returns)
  }

  private func confirmStartOver() {
    startingOver.run { await startOver() }
  }

  private var moreLabel: Text {
    Text("More", tableName: "Onboarding", comment: "[other-options] Opens onboarding's menu")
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
            "Don’t ask me these again", tableName: "AboutYou",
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
  private var stepsAhead: [Components.Schemas.PathOnboardingStep] {
    flow.answers.stepsAhead(view.steps)
  }

  private var progress: SetupProgress? {
    SetupProgress(
      current: step, history: flow.answers.history, steps: stepsAhead,
      followUpCount: view.followUps.count, followUpIndex: flow.followUpIndex)
  }

  var body: some View {
    GenerationFollower(
      generationID: view.generationId, kind: .curriculum, announces: false,
      readGenerationID: { [onboarding, goalID = view.goal.id, tailor] in
        let read = onboarding.onboarding(goalID: goalID, tailor: tailor)
        await read.refresh()
        return read.value?.generationId
      },
      restart: { [onboarding, goalID = view.goal.id] in
        try await onboarding.writeGoal(goalID: goalID)
      },
      readResult: { [onboarding, goalID = view.goal.id, tailor] in
        let read = onboarding.onboarding(goalID: goalID, tailor: tailor)
        await read.refresh()
        return !read.lastReadFailed
      },
      onRunEnd: { [onboarding, goalID = view.goal.id, tailor] in
        Task { await onboarding.onboarding(goalID: goalID, tailor: tailor).refresh() }
      },
      content: { run in
        FirstLessonPoll(run: run, read: view, tailor: tailor) { steps($0) }
      }
    )
  }

  private func firstLesson(_ run: FollowedRun) -> GenerationWait.FirstLesson? {
    run.wait.firstLesson(
      read: view.firstLesson.map { GenerationWait.FirstLesson($0.value1) },
      readGenerationID: view.generationId, generationID: run.id)
  }

  /// Main's: a goal made before its overview shows it after what's required and before the questions
  /// it offers, until the learner chooses Personalize or lesson 1. What the goal's own words already
  /// answered, such as its date, changes nothing.
  private var showsOverview: Bool {
    overview && !tailor && !personalizes && step != .buddy && step != .plan && !isRequired(step)
      && view.guide.state(.personalize) == .current
  }

  /// Main's: the About you questions open behind their intro, the first time they come up.
  private var showsAboutYouIntro: Bool {
    step.profileQuestion != nil && !answersAboutYou && view.guide.aboutYouQuestions > 0
      && !flow.answers.history.contains { $0.profileQuestion != nil }
  }

  /// Answered, a step leaves `required`, and Back still opens it as it was asked: an exam's country
  /// never has a Skip.
  private func isRequired(_ step: Components.Schemas.PathOnboardingStep) -> Bool {
    view.required.contains(step) || askedRequired.contains(step)
      || (step == .contentCountry && view.goal.kind == .exam)
  }

  /// The four dashes over a Personalize question: how far its questions are.
  private var personalizeShare: Double? {
    guard step != .buddy, step != .plan, !isRequired(step), let progress else {
      return nil
    }

    return Double(progress.step - 1) / Double(max(progress.total - 1, 1))
  }

  /// Lesson 1 first: the questions wait, and setup goes on to lesson 1, or plays it when it's
  /// written.
  private func pressOverview(_ press: OverviewPress) {
    overviewPress = press

    switch press {
    case .personalize:
      personalizes = true
    case .lesson:
      // It decides what follows: the questions leave the steps, so setup waits for the reply.
      flow.answer(["question": "questionsLater"], for: step, steps: view.steps, waits: true)

      if view.guide.lesson.state == .ready, let lesson = view.firstLesson?.value1 {
        router.open(.lesson(lessonId: lesson.id, goalId: view.goal.id))
      }
    }
  }

  private func steps(_ run: FollowedRun) -> some View {
    // The screen's own step: a press that lands after it was replaced answers nothing.
    let shown = step
    let firstLesson = firstLesson(run)

    return Group {
      if flow.answers.waitsForAnswers {
        GateWait(note: note)
      } else if showsAboutYouIntro {
        AboutYouIntro(
          count: view.guide.aboutYouQuestions, steps: stepsAhead,
          isBusy: flow.answers.isWaiting,
          onLater: { answer(["forever": false, "question": "skipProfile"], for: shown) },
          onAnswer: { answersAboutYou = true }
        )
        .onboardingColumn()
      } else if showsOverview {
        GoalOverview(
          name: view.goal.displayName, kind: GoalOverview.Kind(view.goal.kind.rawValue),
          guide: view.guide, busy: flow.answers.isWaiting ? overviewPress : nil,
          isDisabled: flow.answers.isWaiting, onPress: pressOverview)
      } else {
        StepScreen(
          step: step, view: view, run: run, firstLesson: firstLesson, tailor: tailor,
          isRequired: isRequired(step), note: note,
          given: flow.answers.givenHere, isWaiting: flow.answers.isWaiting, profile: profile,
          onAnswer: { answer($0, for: shown) },
          onPlacementDone: { try await finishPlacement($0, for: shown) },
          onPickConditions: { conditionPicks = $0 },
          onSent: { [shown] draft in
            if let question = shown.profileQuestion {
              sentDrafts[question] = draft
            }
          }
        )
      }
    }
    .disabled(flow.leavingFrom != nil || startingOver.isRunning)
    .environment(flow)
    .environment(\.barStacksSecondary, true)
    .environment(\.stepHeaderShowsSubject, false)
    .environment(\.onboardingAside, .planSoFar(planFacts))
    .environment(
      \.previousSetupAnswer,
      canGoBack && !flow.answers.isWaiting ? PreviousSetupAnswer(action: back) : nil
    )
    // VoiceOver and Switch Control press for the learner: their presses always count.
    .environment(
      \.setupBarTouches,
      SetupBarTouches(
        ignoresPress: { [flow] now in
          !voiceOver && !switchControl && flow.ignoresBarPress(at: now)
        },
        pressed: { [flow] in flow.pressedBar() })
    )
    .background(TouchDownRecorder { [flow] beganAt in flow.touched(at: beganAt, receivedAt: .now) })
    .id(showsOverview ? nil : step)
    // Once lesson 1 was started, setup is only the plan: "See plan" never shows the question the
    // learner left for the lesson.
    .onChange(of: !tailor && view.steps == [.plan], initial: true) { _, onlyPlan in
      if onlyPlan, step != .plan, flow.answers.queue.answers.isEmpty {
        flow.open(.plan)
      }
    }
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
        ? (personalizeShare == nil || showsOverview ? .title : nil)
        : testTop?.question == nil ? .title : nil
    )
    // A required question has Back only; the ⋯ menu sits over the questions that are optional.
    .taskOptions(
      isShown: testTop == nil && flow.leavingFrom != .finishLater && !isRequiredScreen,
      label: moreLabel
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
      if canGoBack, testTop == nil {
        ToolbarItem(placement: .navigation) {
          Button(action: back) {
            Label {
              Text("Back", tableName: "Onboarding", comment: "Goes back to the previous question")
            } icon: {
              Image(systemName: "chevron.backward")
            }
          }
          .disabled(flow.leavingFrom != nil || flow.answers.isWaiting || startingOver.isRunning)
        }
      }

      if testTop == nil, !showsOverview, let personalizeShare {
        ToolbarItem(placement: .principal) {
          MissionDashes(share: personalizeShare)
        }
      }

      // As on main, Back takes the ✕'s place once there's a step to go back to; "Finish later" stays in the menu.
      if !canGoBack || testTop != nil || flow.leavingFrom == .close {
        ToolbarItem(placement: .cancellationAction) {
          TestClose(top: testTop, isBusy: flow.leavingFrom == .close) { leave(from: .close) }
            .disabled(flow.leavingFrom == .finishLater)
        }
      }
    }
    // Asked from the page on screen: the lessons page covers this one while it's open.
    .modifier(StartOverConfirmation(isPresented: $confirmingStartOver, confirm: confirmStartOver))
    .onDisappear {
      startingOver.leave()
      flow.cancelLeaving()
    }
    .onChange(of: view.required, initial: true) { _, required in
      askedRequired.formUnion(required)
    }
    .onChange(of: flow.answers.goalID) { _, goalID in
      onGoalMoved(goalID)
    }
    .onChange(of: flow.finishedMissions) { _, missions in
      router.celebrate(missions)
    }
    .feedbackSheet(
      isPresented: $reportsSaveProblem,
      context: FeedbackContext(screen: "answers-save-error", reportType: .saveFailure),
      isReport: true
    )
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

  /// The next screen shows on the same press while the answer saves, unless the answer decides what
  /// follows.
  private func answer(_ input: [String: Any], for step: Components.Schemas.PathOnboardingStep) {
    startingOver.outcome = nil
    cameBack = false
    flow.answer(
      input, for: step, steps: view.steps, waits: view.decidesWhatFollows.contains(step))
  }

  /// The About you screen on show, with what it opens on.
  private var profile: ProfileStepModel? {
    guard let question = step.profileQuestion,
      let saved = view.profile.questions.first(where: { $0.id == question })
    else {
      return nil
    }

    let memoryEnabled = view.profile.memoryEnabled
    var context = ProfileScreenContext(skipDeclines: true, memoryEnabled: memoryEnabled)

    // Kept only while this visit's answers still list the question, so Start over and another goal
    // drop it.
    if flow.answers.givenHere != nil, let sent = sentDrafts[question] {
      return ProfileStepModel(question: saved, draft: sent, context: context)
    }

    var draft = ProfileDraft(saved, memoryEnabled: memoryEnabled)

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
  private func finishPlacement(
    _ attemptId: String?, for step: Components.Schemas.PathOnboardingStep
  )
    async throws
  {
    var input: [String: Any] = ["question": "placement"]
    input["attemptId"] = attemptId
    answer(input, for: step)
  }

  private func back() {
    startingOver.outcome = nil
    if !hasPreviousQuestion, let onBackToCard {
      flow.leave(from: .finishLater, onSaved: onBackToCard)
    } else {
      cameBack = true
      flow.back(followUpCount: view.followUps.count, returns: returns)
    }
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
  private static func answeredSteps(_ view: GoalOnboarding) -> [Components.Schemas
    .PathOnboardingStep]
  {
    struct Details: Decodable {
      let answered: [String]?
    }

    let answered =
      (try? PracticeJSON.recode(view.goal.details, as: Details.self))?.answered ?? []

    return answered.compactMap(Components.Schemas.PathOnboardingStep.init(rawValue:))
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
      localized: "That didn’t save. Try again.", table: "Onboarding",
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
    notSaved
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
  let step: Components.Schemas.PathOnboardingStep
  let view: GoalOnboarding
  let run: FollowedRun
  let firstLesson: GenerationWait.FirstLesson?
  let tailor: Bool
  /// The goal can't be planned without it: no Skip, and the buddy says why.
  let isRequired: Bool
  let note: SetupNote?
  let given: OnboardingAnswer?
  /// An answer that decides what follows is saving: its button spins until it's saved.
  let isWaiting: Bool
  let profile: ProfileStepModel?
  let onAnswer: ([String: Any]) -> Void
  let onPlacementDone: (String?) async throws -> Void
  let onPickConditions: ([String]) -> Void
  let onSent: (ProfileDraft?) -> Void

  var body: some View {
    if let profile {
      ProfileStep(
        question: profile.question, context: profile.context, draft: profile.draft,
        onAnswer: onAnswer, onPickConditions: onPickConditions, onSent: onSent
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
            appLanguage: view.goal.language, firstLesson: view.firstLesson?.value1.title,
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
      PlanStep(view: view, run: run, firstLesson: firstLesson, tailor: tailor)
    default:
      QuestionStep(
        given: given, step: step, view: view, subject: subject, isRequired: isRequired,
        onAnswer: onAnswer
      )
      .onboardingColumn()
      .questionShown(step, of: view)
      .sendsAnswer(isSaving: isWaiting, note: note)
    }
  }

  private var subject: String { view.goal.displayName }
}

extension View {
  /// Main's `OnboardingQuestionShown`: a question the learner sees, each time it comes on screen.
  func questionShown(_ step: Components.Schemas.PathOnboardingStep, of view: GoalOnboarding)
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

/// Asks before Start over clears the goal's answers.
private struct StartOverConfirmation: ViewModifier {
  @Binding var isPresented: Bool
  let confirm: () -> Void

  func body(content: Content) -> some View {
    content.confirmationDialog(
      Text(
        "Start over?", tableName: "Onboarding", comment: "Asks before clearing a goal's answers"),
      isPresented: $isPresented, titleVisibility: .visible
    ) {
      Button(role: .destructive, action: confirm) {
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
  }
}
