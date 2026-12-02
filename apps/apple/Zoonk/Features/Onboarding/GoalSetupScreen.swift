import SwiftUI

struct GoalSetupScreen: View {
  let goalId: String

  var body: some View {
    NavigationStack {
      GoalSetupContent(goalID: goalId)
    }
  }
}

/// A screen that comes back shows the same step, since each answer is saved.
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
        GoalSteps(view: view, onStartOver: onStartOver) { goalID = $0 }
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
  let view: GoalOnboarding
  let onStartOver: (() -> Void)?
  /// "Pass an exam" moved a language goal to an exam goal: the steps go on at the new goal.
  let onGoalMoved: (String) -> Void

  /// Read as the goal arrives, not in `body`, which runs on every save, failure and dialog.
  private let planFacts: [PlanFact]
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(WarmUpStore.self) private var warmUps
  @State private var history: [Components.Schemas.OnboardingStep]
  /// A step the learner went Back to, or opened from a later one; nil follows the next step the
  /// server says.
  @State private var revisiting: Components.Schemas.OnboardingStep?
  @State private var scheduleDraft: ScheduleQuestion.Draft?
  @State private var isSaving = false
  @State private var failures = GoalSetupFailures()
  /// Why the last save was refused, when the answer itself was.
  @State private var refusal: OnboardingError?
  @State private var confirmingStartOver = false
  /// Lesson 1, set once the answer saved before it lands. This screen opens it while it's there, so
  /// a Setup closed meanwhile keeps the answer and opens nothing.
  @State private var savedBeforeLesson: String?
  /// Start over's request, cancelled if the screen goes away first, so it never acts after.
  private var startingOver: VisitRequest<Bool> { failures.startingOver }
  @State private var conditionPicks: [String] = []
  /// An open test's bar: its answers are final, so the bar keeps only ✕, as main's test task does.
  @State private var testTop: TestTop?

  init(
    view: GoalOnboarding,
    onStartOver: (() -> Void)?,
    onGoalMoved: @escaping (String) -> Void
  ) {
    self.view = view
    self.onStartOver = onStartOver
    self.onGoalMoved = onGoalMoved
    _history = State(initialValue: Self.answeredSteps(view))
    planFacts = PlanFact.all(
      of: view.goal, today: GoalDate.today(now: .now, timeZone: view.goal.timezone))
  }

  private var step: Components.Schemas.OnboardingStep {
    revisiting ?? view.steps.first ?? .plan
  }

  private var previousStepIndex: Int? {
    history.lastIndex { previous in
      previous != step && (previous != .followUps || !view.followUps.isEmpty)
    }
  }

  @ViewBuilder private var moreActions: some View {
    Group {
      Button {
        router.dismissTask()
      } label: {
        Text(
          "Finish later", tableName: "Onboarding")
        Text("Your answers are kept", tableName: "Onboarding", comment: "Under Finish later")
      }

      if step.profileQuestion != nil {
        Button {
          answer(["forever": true, "question": "skipProfile"])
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
    .disabled(isSaving)
  }

  private var progress: SetupProgress? {
    SetupProgress(current: step, history: history, steps: view.steps)
  }

  var body: some View {
    StepScreen(
      step: step, view: view, isSaving: isSaving, failed: failures.failed,
      refusal: refusal,
      scheduleDraft: scheduleDraft,
      profile: profile,
      onAnswer: { answer($0) },
      onChangeDate: changeDate,
      onPlacementDone: finishPlacement,
      onStartLesson: startLesson,
      onPickConditions: { conditionPicks = $0 }
    )
    .environment(\.onboardingAside, .planSoFar(planFacts))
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
      isShown: step != .plan && testTop == nil,
      label: Text("More", tableName: "Onboarding", comment: "Opens onboarding's menu")
    ) {
      moreActions
    }
    .toolbar {
      if previousStepIndex != nil, step != .plan, testTop == nil {
        ToolbarItem(placement: .navigation) {
          Button(action: back) {
            Label {
              Text("Back", tableName: "Onboarding", comment: "Goes back to the previous question")
            } icon: {
              Image(systemName: "chevron.backward")
            }
          }
          .disabled(isSaving)
        }
      }

      if SetupProgress.showsSkipAll(current: step, steps: view.steps) {
        ToolbarItem(placement: .primaryAction) {
          Button {
            answer(["question": "skipProfile"])
          } label: {
            Text(
              "Skip all", tableName: "AboutYou",
              comment: "Skips the rest of the About you questions")
          }
          .accessibilityLabel(
            Text(
              "Skip the rest of the questions about you", tableName: "AboutYou",
              comment: "VoiceOver name of Skip all")
          )
          .disabled(isSaving)
        }
      }

      if testTop == nil, let progress {
        ToolbarItem(placement: .principal) {
          StepDashes(progress: progress)
        }
      }

      // As on main, Back takes the ✕'s place once there's a step to go back to; "Finish later" stays in the menu.
      if previousStepIndex == nil || step == .plan || testTop != nil {
        ToolbarItem(placement: .cancellationAction) {
          TestClose(top: testTop) { router.dismissTask() }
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
      isSaving = false
    }
    .onChange(of: savedBeforeLesson) { _, lesson in
      if let lesson {
        savedBeforeLesson = nil
        router.open(.lesson(lessonId: lesson))
      }
    }
    .taskThroughPush(id: view.generationId) { await preloadDeck() }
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

  /// One answer saves at a time; a save that fails keeps the learner on this screen with what they
  /// picked.
  private func answer(_ input: [String: Any], beforeLesson lesson: String? = nil) {
    guard !isSaving else {
      return
    }

    isSaving = true
    failures.clear()

    Task {
      defer { isSaving = false }

      do {
        try await save(input)
        savedBeforeLesson = lesson
      } catch is CancellationError {
      } catch {
        failures.answerFailed = true
        refusal = error as? OnboardingError
      }
    }
  }

  /// Lesson 1 from an About you screen, after saving its answer when it holds one. The questions
  /// not reached yet are asked when the learner comes back.
  private func startLesson(_ input: [String: Any]?) {
    guard let lesson = view.firstLesson else {
      return
    }

    if let input {
      answer(input, beforeLesson: lesson.id)
    } else {
      router.open(.lesson(lessonId: lesson.id))
    }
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
    var context = ProfileScreenContext(
      eyebrow: String(
        localized: "About you", table: "AboutYou",
        comment: "Over an About you question in onboarding"),
      skipDeclines: true, memoryEnabled: memoryEnabled)

    // Only a question met for the first time takes these: one the learner answered keeps their answer.
    switch question {
    case .work where saved.status == nil && draft.text.isEmpty:
      if let role = currentRole {
        draft.text = role
        context.jobFromEarlierAnswer = true
      }
    case .learningSupport where revisiting == nil && history.last == .conditions:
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

  private func finishPlacement(_ attemptId: String?) async throws {
    isSaving = true
    defer { isSaving = false }

    var answer: [String: Any] = ["question": "placement"]
    answer["attemptId"] = attemptId
    try await save(answer)
  }

  private func save(_ input: [String: Any]) async throws {
    let answered = step
    let answer = try JSONDecoder().decode(
      OnboardingAnswer.self, from: JSONSerialization.data(withJSONObject: input))
    let updated = try await onboarding.answer(answer, goalID: view.goal.id)
    history.append(answered)
    revisiting = nil

    // Reaching a screen already in the history returns to it as it was, so Back skips the
    // questions opened from it.
    if let seen = history.firstIndex(of: updated.steps.first ?? .plan) {
      history.removeSubrange(seen...)
    }

    if updated.goal.id != view.goal.id {
      onGoalMoved(updated.goal.id)
    }
  }

  private func back() {
    guard let index = previousStepIndex else {
      return
    }
    let previous = history[index]
    history.removeSubrange(index...)

    // What the time question kept for a date change is stale once the learner leaves it by Back.
    if step == .schedule {
      scheduleDraft = nil
    }

    failures.clear()
    revisiting = previous
  }

  /// Back returns to the time question, and so does the date's answer, after any question it raises.
  private func changeDate(_ draft: ScheduleQuestion.Draft) {
    scheduleDraft = draft
    history.append(step)
    failures.clear()
    revisiting = .targetDate
  }

  private func startOver() async -> Bool? {
    isSaving = true
    defer { if !Task.isCancelled { isSaving = false } }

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

/// What an About you step opens on.
private struct ProfileStepModel {
  let question: ProfileQuestionView
  let draft: ProfileDraft
  let context: ProfileScreenContext
}

private struct StepScreen: View {
  let step: Components.Schemas.OnboardingStep
  let view: GoalOnboarding
  let isSaving: Bool
  let failed: Bool
  let refusal: OnboardingError?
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
        isSaving: isSaving, failed: failed, onAnswer: onAnswer, onStartLesson: onStartLesson,
        onPickConditions: onPickConditions
      )
      .onboardingColumn()
      .questionShown(step, of: view)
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
      PlanStep(view: view)
    case .schedule:
      ScheduleQuestion(
        view: view, draft: scheduleDraft, isSaving: isSaving, failed: failed, refusal: refusal,
        onAnswer: onAnswer, onChangeDate: onChangeDate
      )
    default:
      QuestionStep(
        step: step, view: view, subject: subject, isSaving: isSaving, failed: failed,
        onAnswer: onAnswer
      )
      .onboardingColumn()
      .questionShown(step, of: view)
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

@MainActor
@Observable
final class GoalSetupFailures {
  var answerFailed = false
  let startingOver = VisitRequest<Bool>()
  var failed: Bool { answerFailed || startingOver.outcome == true }

  func clear() {
    answerFailed = false
    startingOver.outcome = nil
  }
}
