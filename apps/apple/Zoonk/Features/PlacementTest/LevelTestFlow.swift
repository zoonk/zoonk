import SwiftUI

/// What a language's level test shows. Main's `useLanguagePlanTest` phases.
enum LanguageTestPhase: Equatable {
  case loading
  case loadFailed
  /// No test is open: the offer, with the test's facts.
  case offer(LevelTest)
  /// The test's questions are being written; `generationID` once the learner's Start joined the run.
  case preparing(attemptID: String, generationID: String?)
  /// `canStop`: "Stop and use my answers" shows only once stopping saves something.
  case question(
    attemptID: String, LevelTest.Question, selectsAll: Bool, number: Int, total: Int,
    canStop: Bool)
  case finish(attemptID: String)
  case result(PlacementTestResult?)

  init(opened test: LevelTest, testOutFirst: Bool = false) {
    guard let attemptID = test.attemptId else {
      self = .offer(test)
      return
    }

    if let result = test.result, result.attemptId == attemptID {
      self = testOutFirst ? .offer(test) : .result(result)
    } else if test.status == .preparing {
      self = .preparing(attemptID: attemptID, generationID: nil)
    } else {
      self = Self(test, attemptID: attemptID) ?? .finish(attemptID: attemptID)
    }
  }

  /// The test's next question; nil while it's written or once it asks nothing more.
  init?(_ test: LevelTest, attemptID: String) {
    guard test.status == .ready, let next = test.next, next.isQuestion,
      let question = next.question
    else {
      return nil
    }

    self = .question(
      attemptID: attemptID, question, selectsAll: next.kind == .confirmation,
      number: (test.answered ?? 0) + 1, total: test.total, canStop: test.canStop == true)
  }
}

/// A language's level test, in onboarding and from the plan: the offer, its questions and the levels
/// it found. On the plan it offers the next level's test-out, which opens on its own screen. Main's
/// `LanguagePlanTestFlow`.
struct LevelTestFlow: View {
  enum Opening: Equatable {
    case read
    /// The learner already asked for the test: its start goes first.
    case start
  }

  let goalID: String
  let targetLanguage: String
  /// The next level the learner can test out of; nil when none is left, and in onboarding.
  let testOutLevel: String?
  /// Opened from a lesson's "Test out of" offer: the offer picks the test-out.
  var testOutFirst = false
  var opening = Opening.read
  /// The plan's result opens the next lesson.
  var onStartLesson: ((String) -> Void)?
  /// The plan's: opens the test-out of a level on its own screen.
  var onTestOut: ((String) -> Void)?
  /// Onboarding's: the learner's own language, which the result offers to switch the app to.
  var appLanguage: String?
  /// Onboarding's first lesson by its name, where it's known.
  var firstLesson: String?
  /// Onboarding's "First lesson".
  var onFirstLesson: (() async throws -> Void)?
  var onOnboardingDone: ((String?) async throws -> Void)?
  let onDone: () async throws -> Void

  @Environment(MissionMomentInbox.self) private var moments
  @Environment(OnboardingStore.self) private var store
  @Environment(PlanStore.self) private var plans
  /// What this visit's finish ended: its moment plays once the result closes, whichever way.
  @State private var finishedMissions: OnboardingMissions?
  @State private var undoRequest = VisitRequest<Bool>()
  @State private var savedTest: LevelTest?
  @State private var phase = LanguageTestPhase.loading
  @State private var pressed: FocusTestPress?
  @State private var failed = false
  @State private var isAnswering = false
  @State private var answerFailures = 0
  @State private var failedAnswer: SentAnswer?
  @State private var shownAt = ContinuousClock.now
  @State private var visit = TestVisit()
  /// The open test's facts, for the analytics of its screens.
  @State private var total: Int?
  @State private var showsSaveReport = false
  @State private var tasks = ScreenTasks()
  @State private var update = TestUpdate()

  private var isOnboarding: Bool { onOnboardingDone != nil }

  var body: some View {
    Group {
      if update.isNeeded {
        PracticeLoadFailureView(error: .updateNeeded) {}
      } else {
        content
      }
    }
    .trackQuestionTime($shownAt)
    .task { await open() }
    .onDisappear {
      tasks.cancel()
      undoRequest.leave()
      moments.hear(finishedMissions)
      finishedMissions = nil
    }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "level-test", reportType: .saveFailure), isReport: true)
  }

  private var context: AnalyticsEvent.TestContext {
    var attemptID: String?

    switch phase {
    case .preparing(let id, _), .question(let id, _, _, _, _, _), .finish(let id):
      attemptID = id
    case .result(let result):
      attemptID = result?.attemptId
    case .loading, .loadFailed, .offer:
      break
    }

    return AnalyticsEvent.TestContext(
      goalID: goalID, test: .language, surface: isOnboarding ? .onboarding : .plan,
      questions: total, attemptID: attemptID)
  }

  @ViewBuilder
  private var content: some View {
    switch phase {
    case .loading:
      StepLoading()
    case .loadFailed:
      PracticeLoadFailureView(error: .unavailable) {
        phase = .loading
        Task { await open() }
      }
    case .offer(let test):
      offer(test)
    case .preparing(let attemptID, let generationID):
      preparing(attemptID: attemptID, generationID: generationID)
    case .question(let attemptID, let question, let selectsAll, let number, let total, let canStop):
      LevelTestQuestionScreen(
        question: question, selectsAll: selectsAll, number: number, total: total,
        canStop: canStop,
        isSaving: isAnswering || pressed != nil,
        failures: answerFailures, context: context, onReport: { showsSaveReport = true },
        onAnswer: { answer(question, attemptID: attemptID, with: $0, skips: $1) },
        onDeferAudio: {
          answer(question, attemptID: attemptID, with: .dontKnow, skips: false, defersAudio: true)
        },
        onStop: { save(.other) { try await finish(attemptID) } },
        onRetryAudio: {
          var retry = question
          retry.audioUnconfirmed = false
          retry.audioPending = true
          phase = .question(
            attemptID: attemptID, retry, selectsAll: selectsAll, number: number,
            total: total, canStop: canStop)
        }
      )
      .id("\(attemptID):\(question.id)")
      .onAppear {
        shownAt = .now
        visit.firstQuestion(context, number: number, sitting: attemptID).map(UsageAnalytics.track)
      }
      .task(id: "\(question.id) \(question.audioPending) \(question.audioUnconfirmed)") {
        await waitForAudio(question, attemptID: attemptID)
      }
    case .finish(let attemptID):
      TestOutcome(
        title: Text(TestCopy.answersSaved),
        failureMessage: LocalizedStringResource(
          "That didn’t go through. Try again in a moment.", table: "Plan"),
        isSaving: isAnswering || pressed != nil, failed: failed
      ) {
        save(.main) { try await finish(attemptID) }
      }
    case .result(let result):
      let undo = undo(changeId: result?.changeId, lessons: result?.lessonsSkipped ?? 0)
      LanguageTestResultView(
        result: result, targetLanguage: targetLanguage, testOutLevel: testOutLevel,
        pressed: pressed, failed: failed, undo: undo, onboarding: isOnboarding,
        appLanguage: appLanguage,
        onRetake: savedTest.map { test in
          {
            savedTest = nil
            phase = .offer(test)
          }
        }
      ) {
        if !isOnboarding, savedTest == nil, undoRequest.outcome != true,
          let lesson = result?.nextLesson,
          let onStartLesson
        {
          UsageAnalytics.track(.testLessonStarted(context, lessonID: lesson.id))
          onStartLesson(lesson.id)
        } else {
          save(.main) { try await leave() }
        }
      } onTestOut: {
        testOut()
      }
    }
  }

  /// Onboarding's level test or "First lesson"; on the plan the level test, with the next level's
  /// test-out beside it when there is one.
  private func offer(_ test: LevelTest) -> some View {
    let levelTest = TestCopy.testCard(
      label: String(localized: PlacementTestCopy.levelTestName(targetLanguage)),
      questions: test.total,
      minutes: test.estimatedMinutes)
    let testOutCard = testOutLevel.map { level in
      TestOfferCard(
        id: .testOut, label: PlacementTestCopy.testOut(level),
        line: String(
          localized: "Skip \(level) if you already know it", table: "Onboarding",
          comment:
            "What a language level's test-out does, such as \"Skip B2 if you already know it\""))
    }
    let cards = isOnboarding ? [levelTest] : [levelTest] + (testOutCard.map { [$0] } ?? [])

    return TestOffer(
      cards: cards,
      title: isOnboarding
        ? Text(
          "Already know some \(Locale.current.languageName(targetLanguage))?",
          tableName: "Onboarding",
          comment: "Title of onboarding's level test offer; the argument is a language, like Hebrew"
        )
        : Text(TestCopy.skipWhatYouKnow),
      description: isOnboarding ? nil : Text(TestCopy.findsSkips),
      says: isOnboarding
        ? Text(
          "A short test finds the lessons you can skip.", tableName: "Onboarding",
          comment: "The buddy, on onboarding's level test offer")
        : nil,
      preselected: testOutFirst && testOutCard != nil ? .testOut : .quick,
      context: AnalyticsEvent.TestContext(
        goalID: goalID, test: .language, surface: isOnboarding ? .onboarding : .plan,
        questions: test.total),
      isSaving: pressed != nil, failed: failed,
      onNotNow: {
        UsageAnalytics.track(.testSkipped(context))
        if isOnboarding, let onFirstLesson {
          save(.other) { try await goOnUnlessLeft(onFirstLesson) }
        } else {
          save(.other) { try await goOnUnlessLeft(onDone) }
        }
      },
      isOnboarding: isOnboarding,
      onStart: { row in
        if row == .testOut {
          testOut()
        } else {
          save(.main) { try await start() }
        }
      })
  }

  private func undo(changeId: String?, lessons: Int) -> PlacementResultUndo? {
    PlacementResultUndo(
      goalId: goalID, changeId: changeId, lessons: lessons, request: undoRequest,
      plans: plans, disabled: pressed != nil)
  }

  /// "Getting your test ready", with the way on available at once: onboarding's "Skip" and its
  /// note, the plan's "Not now". A run that failed offers "Try again".
  private func preparing(attemptID: String, generationID: String?) -> some View {
    GenerationWaitView(
      title: LocalizedStringResource(
        "Getting your test ready", table: "Onboarding"),
      generationID: generationID,
      kind: .levelTestBank,
      restart: { try await store.prepareLevelTest(goalID: goalID) },
      readResult: { await read(attemptID: attemptID) },
      leading: { EmptyView() }
    )
    .bottomBar(
      note: PlacementWaitScreen.skipNote(failed: failed && pressed == nil)
    ) {
      VStack(spacing: 12) {
        if isOnboarding {
          PlayLessonNowButton(goalID: goalID)
        }

        BusyButton(isBusy: pressed == .other, icon: isOnboarding ? .skip : nil) {
          save(.other) { try await leave() }
        } label: {
          if isOnboarding {
            Text("Skip", tableName: "Onboarding", comment: "Skips an optional onboarding question")
          } else {
            Text(PlacementTestCopy.notNow)
          }
        }
        .quietAction()
        .buttonSizing(.flexible)
      }
    }
    .onboardingColumn()
    .testTop(.open)
    // Without the run's id, as when the learner comes back to a test still being written, the
    // wait reads the test until it's ready.
    .task(id: generationID == nil ? attemptID : nil) {
      guard generationID == nil else {
        return
      }

      while case .preparing = phase, !Task.isCancelled {
        try? await Task.sleep(for: .seconds(3))
        _ = await read(attemptID: attemptID)
      }
    }
  }

  private func open() async {
    guard phase == .loading else {
      return
    }

    do {
      switch opening {
      case .start:
        try await start()
      case .read:
        let test = try await update.reading { try await store.languageTest(goalID: goalID) }
        total = test.total
        phase = LanguageTestPhase(opened: test, testOutFirst: testOutFirst && testOutLevel != nil)
        if !isOnboarding, case .result = phase { savedTest = test }
      }
    } catch is CancellationError {
    } catch {
      phase = .loadFailed
    }
  }

  /// Shows the test once it's ready; false when it couldn't be read.
  private func read(attemptID: String) async -> Bool {
    guard
      let test = try? await update.reading({
        try await store.languageTest(goalID: goalID, attemptID: attemptID)
      })
    else {
      return false
    }

    if test.status == .ready, case .preparing = phase {
      try? await show(test, attemptID: attemptID)
    }

    return true
  }

  /// A wait that ends on another question (another device moved the test on) shows where the
  /// test is now, so the screen never keeps waiting on a question the test left.
  private func waitForAudio(_ question: LevelTest.Question, attemptID: String) async {
    guard question.audioPending, question.audio == nil, !question.audioUnconfirmed else {
      return
    }

    let shown: LevelTest.Question?

    do {
      shown = try await question.waitingForAudio(read: {
        try await update.reading {
          try await store.languageTest(goalID: goalID, attemptID: attemptID)
        }
      })
    } catch {
      return
    }

    guard !Task.isCancelled,
      case .question(
        let currentAttempt, let current, let selectsAll, let number, let total, let canStop) = phase,
      currentAttempt == attemptID, current.id == question.id
    else {
      return
    }

    if let shown {
      phase = .question(
        attemptID: attemptID, shown, selectsAll: selectsAll, number: number, total: total,
        canStop: canStop)
    } else if let test = try? await update.reading({
      try await store.languageTest(goalID: goalID, attemptID: attemptID)
    }) {
      try? await show(test, attemptID: attemptID)
    } else {
      var unconfirmed = current
      unconfirmed.audioUnconfirmed = true
      phase = .question(
        attemptID: attemptID, unconfirmed, selectsAll: selectsAll, number: number, total: total,
        canStop: canStop)
    }
  }

  /// A button's save: it spins, the other waits, and a save that fails stays on screen to try again.
  private func save(_ button: FocusTestPress, _ action: @escaping () async throws -> Void) {
    guard pressed == nil, !isAnswering, !undoRequest.isRunning else {
      return
    }

    pressed = button
    failed = false

    tasks.run {
      defer { pressed = nil }

      do {
        try await action()
      } catch is CancellationError {
      } catch {
        failed = true
      }
    }
  }

  /// Leaves the test: onboarding goes on with setup, the plan goes back to itself. Onboarding's
  /// step takes a course's attempt only, so the level test goes on without one.
  private func leave() async throws {
    if let onOnboardingDone {
      try await goOnUnlessLeft { try await onOnboardingDone(nil) }
    } else {
      try await goOnUnlessLeft(onDone)
    }
  }

  /// The accepted start, which opens the test or goes on with the open one.
  private func start() async throws {
    visit.started()
    let test = try await update.reading { try await store.startLanguageTest(goalID: goalID) }
    total = test.total

    guard let attemptID = test.attemptId else {
      throw APIError.unavailable
    }

    if let result = test.result, result.attemptId == attemptID {
      phase = .result(result)
      return
    }

    guard test.status == .ready else {
      // The learner's Start joins the run writing the questions, so the wait can follow it.
      let generationID = try? await store.prepareLevelTest(goalID: goalID)
      phase = .preparing(attemptID: attemptID, generationID: generationID)

      if generationID == nil {
        _ = await read(attemptID: attemptID)
      }
      return
    }

    try await show(test, attemptID: attemptID)
  }

  /// A test that asks nothing more closes in the same save.
  private func show(_ test: LevelTest, attemptID: String) async throws {
    if let next = LanguageTestPhase(test, attemptID: attemptID) {
      shownAt = .now
      phase = next
    } else if test.status == .ready {
      phase = .finish(attemptID: attemptID)
      try await finish(attemptID)
    }
  }

  private func finish(_ attemptID: String) async throws {
    do {
      let finish = try await store.finishLanguageTest(goalID: goalID, attemptID: attemptID)
      finishedMissions = finish.onboardingMissions
      undoRequest.leave()
      phase = .result(finish.result)
    } catch is CancellationError {
      throw CancellationError()
    } catch {
      phase = .finish(attemptID: attemptID)
      failed = true
    }
  }

  /// `defersAudio`: "Can't listen now", which ends listening without scoring the question; the
  /// test goes straight to its result.
  private func answer(
    _ question: LevelTest.Question, attemptID: String, with answer: PracticeAnswer, skips: Bool,
    defersAudio: Bool = false
  ) {
    guard !isAnswering, pressed == nil else {
      return
    }

    isAnswering = true
    let sent = SentAnswer(
      answer: answer, sender: answer.isDontKnow ? .notSure : .check,
      measuredMs: Int(shownAt.duration(to: .now).components.seconds * 1000), failed: failedAnswer)

    tasks.run {
      defer { isAnswering = false }

      do {
        if failedAnswer != nil {
          let current = try await update.reading {
            try await store.languageTest(goalID: goalID, attemptID: attemptID)
          }
          try Task.checkCancellation()
          let opened = LanguageTestPhase(opened: current)
          guard case .question(let id, let next, _, _, _, _) = opened, id == attemptID,
            next.id == question.id
          else {
            failedAnswer = nil
            answerFailures = 0
            phase = opened
            if !isOnboarding, case .result = opened { savedTest = current }
            if case .finish(let id) = opened, id == attemptID {
              try await finish(id)
            }
            return
          }
        }

        let skipped = if skips, case .dontKnow = answer { true } else { false }
        let test = try await update.reading {
          try await store.answerLevelTest(
            goalID: goalID, questionID: question.id, answerIndex: answer.levelTestIndex,
            answerIndices: answer.levelTestIndices, skipped: skipped, audioDeferred: defersAudio,
            duration: .milliseconds(sent.durationMs), attemptID: attemptID)
        }
        answerFailures = 0
        failedAnswer = nil
        try await show(test, attemptID: attemptID)
      } catch is CancellationError {
      } catch {
        failedAnswer = sent
        answerFailures += 1
      }
    }
  }

  private func testOut() {
    if let testOutLevel {
      onTestOut?(testOutLevel)
    }
  }
}

/// A language's level test, taken from the plan.
struct LevelTestScreen: View {
  let goalId: String
  var testOutFirst = false

  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @Environment(SessionStore.self) private var session

  var body: some View {
    let plan = plans.plan(goalId: goalId)
    let standing = plans.languageStanding(goalId: goalId)

    NavigationStack {
      Group {
        switch standing.state {
        // The offer's test-out card and its picked choice come from the plan, so it waits for it.
        case .loaded where !plan.state.hasContent:
          if case .failed(let error) = plan.state {
            PracticeLoadFailureView(error: error, reports: nil) { Task { await plan.refresh() } }
          } else {
            StepLoading()
          }
        case .loaded(let standing):
          LevelTestFlow(
            goalID: goalId, targetLanguage: standing.goal.targetLanguage,
            testOutLevel: plan.value?.plan.placementTest?.nextTestOutLevel,
            testOutFirst: testOutFirst,
            onStartLesson: { lessonId in
              dismiss()
              router.open(.lesson(lessonId: lessonId))
            },
            onTestOut: { level in
              dismiss()
              router.open(.testOut(.start(.level(level))))
            }
          ) {
            dismiss()
          }
          .id(session.authenticatedSession)
        case .failed(let error):
          PracticeLoadFailureView(error: error, reports: nil) { Task { await standing.refresh() } }
        case .empty:
          NotFoundView()
        case .idle, .loading:
          StepLoading()
        }
      }
      .testTask(name: Text(PlacementTestCopy.levelTestName(standing.value?.goal.targetLanguage))) {
        dismiss()
      }
    }
    .loads(plan, standing, refreshable: false)
  }
}
