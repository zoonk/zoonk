import SwiftUI

/// Where the test runs: inside onboarding before the plan is shown, or on a plan already there.
enum FocusTestHost {
  case onboarding
  case plan
}

enum FocusTestPress {
  case main
  case other
}

extension ScreenTasks {
  /// A button's save: it spins, the other waits, and a save that fails stays on screen to try again.
  func save(
    _ button: FocusTestPress, pressed: Binding<FocusTestPress?>, failed: Binding<Bool>,
    _ action: @escaping () async throws -> Void
  ) {
    pressed.wrappedValue = button
    failed.wrappedValue = false

    run {
      defer { pressed.wrappedValue = nil }

      do {
        try await action()
      } catch is CancellationError {
      } catch {
        failed.wrappedValue = true
      }
    }
  }
}

/// An exam goal's Focus test: its invitation, its questions, its resume screen and its checkpoint,
/// the same in onboarding's placement step and on a plan. Each answer saves at once; core decides
/// what to ask, how many and when a sitting is over, and the screen says it. Main's `FocusTestFlow`.
struct FocusTestFlow: View {
  let goalID: String
  /// The goal's name, over a question with no subject of its own.
  let subject: String
  let host: FocusTestHost
  /// The goal being set up, for its wait's run and deck; nil on a plan that's already there.
  var onboarding: GoalOnboarding?
  /// On a plan: the focus sheet, for the checkpoint's Change focus.
  var changeFocus: (() -> Void)?
  /// The focus sheet is open over the checkpoint. Coming back from it opens the checkpoint again,
  /// as a new visit, since the focus it explains may have changed.
  var isChoosingFocus = false
  /// The learner already chose to start, such as on Today: the test opens on its first question
  /// instead of offering itself again.
  var startsTest = false
  /// Leaves the test: onboarding saves its step, a plan goes back to itself.
  let onDone: () async throws -> Void

  @Environment(MissionMomentInbox.self) private var moments
  @Environment(OnboardingStore.self) private var store
  /// What this visit's finish ended: its moment plays once the checkpoint closes, whichever way.
  @State private var finishedMissions: OnboardingMissions?
  @State private var opening: Resource<GoalPlacement>?
  /// Where the learner's saves and the wait took the test; until then it shows the opening read.
  @State private var reached: FocusTestPhase?
  @State private var pressed: FocusTestPress?
  @State private var failed = false
  @State private var isAnswering = false
  @State private var questionFailures = 0
  @State private var submission: FocusSubmission?
  @State private var shownAt = ContinuousClock.now
  @State private var showsSaveReport = false
  @State private var waitRound = 0
  /// The saves and answers: a test left during one does nothing when it answers.
  @State private var tasks = ScreenTasks()
  @State private var update = TestUpdate()
  /// `startsTest`'s start ran; one that failed offers the test with its Start to try again.
  @State private var triedStart = false
  /// The goal's run while its questions are written, as the wait shows it.
  @State private var run: GenerationWait?
  @State private var waitStartedAt = Date.now
  @State private var visit = TestVisit()

  private var waitRun: GenerationWait {
    let kind: GenerationWait.Kind = host == .onboarding ? .placement : .placementQuestions
    return run ?? GenerationWait(kind: kind, since: waitStartedAt).started
  }

  var body: some View {
    Group {
      if update.isNeeded {
        PracticeLoadFailureView(error: .updateNeeded) {}
      } else if let opening {
        test(opening)
          .loads(opening, refreshable: false)
          .id(ObjectIdentifier(opening))
      } else {
        StepLoading()
      }
    }
    .trackQuestionTime($shownAt)
    .onAppear {
      if opening == nil {
        opening = store.openingPlacement(goalID: goalID)
      }
    }
    .onDisappear {
      tasks.cancel()
      moments.hear(finishedMissions)
      finishedMissions = nil
    }
    .onChange(of: isChoosingFocus) {
      if !isChoosingFocus, case .checkpoint = phase {
        reached = nil
        opening = store.openingPlacement(goalID: goalID)
      }
    }
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "focus-test-question", reportType: .saveFailure),
      isReport: true)
  }

  private var phase: FocusTestPhase {
    reached ?? opening?.value.map { FocusTestPhase($0, opening: true) } ?? .loading
  }

  @ViewBuilder
  private func test(_ opening: Resource<GoalPlacement>) -> some View {
    if reached == nil, case .failed(let error) = opening.state {
      PracticeLoadFailureView(error: error, reports: nil) { Task { await opening.refresh() } }
    } else if phase == .unavailable {
      ready
    } else {
      // A test the learner already started opens once its questions are written.
      WaitHold(
        isReady: !phase.isWaiting, holds: !startsTest,
        announcement: PlacementWaitScreen.questionsReady
      ) { stage in
        switch stage {
        case .waiting(let holding): waiting(holding: holding)
        case .ready: ready
        }
      }
    }
  }

  @ViewBuilder
  private var ready: some View {
    switch phase {
    case .loading, .waiting:
      StepLoading()
    case .unavailable:
      PlacementUnavailable(isSaving: pressed != nil, failed: failed) {
        save(.main) { try await leave(closing: host == .onboarding) }
      }
    case .invitation(let focusTest):
      if startsTest, !triedStart {
        StepLoading()
          .task { await startOnOpen() }
      } else {
        invitation(focusTest)
      }
    case .question(let asked):
      question(asked)
    case .ended(let sitting):
      FocusTestEnded(isSaving: pressed != nil, failed: failed) {
        save(.main) { try await close(sitting) }
      }
    case .checkpoint(let focusTest):
      FocusTestCheckpoint(
        focusTest: focusTest, host: host, goalID: goalID, changeFocus: changeFocus,
        pressed: pressed, failed: failed
      ) {
        save(.main) { try await onDone() }
      } onContinueTest: {
        save(.other) { try await start(.wholeCourse) }
      }
    }
  }

  /// Onboarding's quick test; the plan's every length.
  private func invitation(_ focusTest: FocusTest) -> some View {
    let findsFocus = focusTest.suggestsFocus
    let onboarding = host == .onboarding
    let offers = onboarding ? Array(focusTest.offers.prefix(1)) : focusTest.offers
    let isChoice = offers.count > 1
    let questions = offers.first?.questions

    return TestOffer(
      cards: offers.map { offer in
        TestCopy.testCard(
          offer.length.row,
          label: String(
            localized: isChoice ? FocusTestCopy.name(of: offer.length) : FocusTestCopy.name),
          questions: offer.questions, minutes: offer.minutes)
      },
      title: Text(FocusTestCopy.title(findsFocus: findsFocus)),
      description: onboarding
        ? nil
        : Text(isChoice ? FocusTestCopy.fullLine : FocusTestCopy.offerLine(findsFocus: findsFocus)),
      says: onboarding ? Text(FocusTestCopy.offerLine(findsFocus: findsFocus)) : nil,
      preselected: offers.first?.length.row ?? .quick, context: context(questions: questions),
      isSaving: pressed != nil, failed: failed,
      onNotNow: {
        UsageAnalytics.track(.testSkipped(context(questions: questions)))
        // Onboarding saves its step's skip; the plan starts from the level the learner gave.
        save(.other) { try await leave(closing: onboarding) }
      },
      isOnboarding: onboarding,
      onStart: { row in
        let length = offers.first { $0.length.row == row }?.length
        save(.main) { try await start(length) }
      })
  }

  private func context(questions: Int?, attemptID: String? = nil) -> AnalyticsEvent.TestContext {
    AnalyticsEvent.TestContext(
      goalID: goalID, test: .focus, surface: host == .onboarding ? .onboarding : .plan,
      questions: questions, attemptID: attemptID)
  }

  private func question(_ asked: FocusTestQuestion) -> some View {
    let sitting = asked.sitting
    let analytics = context(questions: sitting.questions, attemptID: sitting.id)
    let held = submission?.belongs(to: asked) == true ? submission : nil

    return PlacementQuestionScreen(
      subject: sitting.subject?.name ?? subject, number: sitting.answered + 1,
      total: sitting.questions, question: asked.question, labels: asked.labels,
      isSaving: isAnswering, failures: held == nil ? 0 : max(1, questionFailures),
      heldAnswer: held?.answer,
      retry: held.map { value in { send(value, to: asked) } },
      stopHint: sitting.hint == .manyUnknown
        ? LocalizedStringResource(
          "Haven’t studied most of this yet? That’s fine. You can stop here and start learning.",
          table: "FocusTest",
          comment: "Above Stop, after several \"I don't know yet\" in a row in the Focus test")
        : nil,
      context: analytics,
      onReport: { showsSaveReport = true },
      onAnswer: { answer in
        let durationMs = shownAt.duration(to: .now).milliseconds
        send(FocusSubmission(asked, answer: answer, durationMs: durationMs), to: asked)
      },
      onStop: { send(FocusSubmission(asked), to: asked) },
      media: { EmptyView() }
    )
    .id("\(sitting.id):\(asked.question.itemId)")
    // A question held behind the wait is timed from when it shows.
    .onAppear {
      if submission?.belongs(to: asked) != true {
        submission = FocusSubmission.restore(asked)
        questionFailures = 0
      }
      shownAt = .now
      visit.firstQuestion(
        analytics, number: sitting.answered + 1, sitting: sitting.id
      ).map(UsageAnalytics.track)
    }
  }

  private func waiting(holding: WaitHolding?) -> some View {
    let (answered, failure): (Bool, GenerationFailure?) =
      if case .waiting(let answered, let failure, _) = phase { (answered, failure) } else {
        (false, nil)
      }

    return PlacementWaitScreen(
      onboarding: onboarding, goalID: goalID, run: waitRun, failure: failure, holding: holding,
      isActing: pressed == .main,
      skip: .init(
        label: answered
          ? Text(FocusTestCopy.seeResult)
          : host == .onboarding
            ? Text(
              "Skip", tableName: "Onboarding", comment: "Skips an optional onboarding question")
            : Text(FocusTestCopy.notNow),
        isBusy: pressed == .other, failed: failed
      ) {
        save(.other) { try await leave(closing: answered || host == .onboarding) }
      },
      onRetry: { failure in
        // A writer that failed starts again from the sitting's start; a lost connection reads again.
        if failure == .generation {
          save(.main) { try await start() }
        } else {
          reached = .waiting(answered: answered, failure: nil, sitting: phase.sitting)
          waitRound += 1
        }
      }
    )
    .taskThroughPush(id: failure == nil ? waitRound : nil) { await waitForQuestions() }
  }

  private func save(_ button: FocusTestPress, _ action: @escaping () async throws -> Void) {
    guard pressed == nil, !isAnswering else {
      return
    }

    tasks.save(button, pressed: $pressed, failed: $failed, action)
  }

  /// Opens a sitting of `length`, or the one offered first; asked again, it answers with the one open.
  private func start(_ length: FocusTest.Length? = nil) async throws {
    visit.started()
    try await show(
      try await update.reading {
        try await store.startPlacementSitting(goalID: goalID, length: length)
      })
  }

  private func startOnOpen() async {
    do {
      try await start()
    } catch is CancellationError {
      return
    } catch {
      failed = true
    }

    triedStart = true
  }

  /// A sitting that's over closes in the same save; if that fails, its screen holds the retry.
  private func show(_ placement: GoalPlacement, from sittingID: String? = nil) async throws {
    let next = FocusTestPhase(placement, opening: false)

    guard case .ended(let sitting) = next, sittingID == nil || sittingID == sitting.id else {
      reached = next
      return
    }

    do {
      try await close(sitting)
    } catch {
      reached = next
      throw error
    }
  }

  /// Closing applies the answers; a test that still has none is only skipped, and the host moves on.
  private func close(_ sitting: FocusTest.Sitting?) async throws {
    let focusTest: FocusTest?
    do {
      let finish = try await store.finishPlacement(goalID: goalID, sitting: sitting)
      focusTest = finish.focusTest
      finishedMissions = finish.missions
    } catch is CancellationError {
      throw CancellationError()
    } catch {
      let current = FocusTestPhase(
        try await update.reading { try await store.placement(goalID: goalID) }, opening: true)
      guard current.sitting?.id != sitting?.id || current.sitting?.answered != sitting?.answered
      else {
        throw error
      }
      submission = nil
      questionFailures = 0
      reached = current
      return
    }

    if let focusTest, focusTest.checkpoint != nil {
      reached = .checkpoint(focusTest)
    } else {
      try await goOnUnlessLeft(onDone)
    }
  }

  /// Leaving onboarding's step with nothing answered still saves its skip ("Skip"); a plan
  /// that's already there only goes back to itself.
  private func leave(closing: Bool) async throws {
    if closing {
      try await close(phase.sitting)
    } else {
      try await goOnUnlessLeft(onDone)
    }
  }

  private func send(_ sent: FocusSubmission, to asked: FocusTestQuestion) {
    guard !isAnswering, pressed == nil, sent.belongs(to: asked) else { return }
    isAnswering = true
    failed = false
    submission = sent
    sent.keep()

    tasks.run {
      defer { isAnswering = false }
      guard let answer = sent.answer else {
        do {
          try await close(asked.sitting)
          sent.drop()
          submission = nil
          questionFailures = 0
        } catch is CancellationError {
        } catch {
          questionFailures += 1
        }
        return
      }

      let result: Components.Schemas.PlacementAnswerResult
      do {
        result = try await update.reading {
          try await store.answerPlacement(
            goalID: goalID, itemID: asked.question.itemId, answer: answer,
            duration: .milliseconds(sent.durationMs), attemptID: asked.sitting.id)
        }
      } catch is CancellationError {
        return
      } catch {
        let read = try? await update.reading { try await store.placement(goalID: goalID) }
        guard !Task.isCancelled else { return }
        if let read {
          let current = FocusTestPhase(read, opening: true)
          if !current.isAsking(asked) {
            sent.drop()
            submission = nil
            questionFailures = 0
            reached = current
            return
          }
        }
        questionFailures += 1
        return
      }

      sent.drop()
      questionFailures = 0
      submission = nil
      do {
        try await show(result.placement, from: asked.sitting.id)
      } catch is CancellationError {
      } catch {
        failed = true
      }
    }
  }

  private func waitForQuestions() async {
    guard case .waiting(let answered, failure: nil, _) = phase else {
      return
    }

    let followed = await PlacementWaitScreen.follow(
      generationID: onboarding?.generationId, store: store,
      apply: { event in
        var updated = waitRun
        updated.apply(event)
        run = updated
      },
      isWaiting: {
        guard phase.readsForQuestions else {
          return false
        }

        // A save leaving the wait skips this read, and the wait goes on in case that save fails.
        guard pressed == nil else {
          return true
        }

        if let placement = try? await update.reading({ try await store.placement(goalID: goalID) }),
          phase.readsForQuestions
        {
          await arrive(at: placement, answered: answered)
        }

        return phase.readsForQuestions
      })

    if !followed, phase.readsForQuestions {
      reached = .waiting(answered: answered, failure: .connection, sitting: phase.sitting)
    }
  }

  /// What the wait read. Questions for a test the learner asked for start it, and a start that
  /// fails waits for Try again instead of starting again on its own.
  private func arrive(at placement: GoalPlacement, answered: Bool) async {
    guard startsTest, case .invitation = FocusTestPhase(placement, opening: false) else {
      try? await show(placement)
      return
    }

    do {
      try await start()
    } catch is CancellationError {
    } catch {
      if phase.readsForQuestions {
        reached = .waiting(answered: answered, failure: .generation, sitting: phase.sitting)
      }
    }
  }
}
