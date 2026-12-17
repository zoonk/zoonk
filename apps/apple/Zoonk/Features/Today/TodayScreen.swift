import SwiftUI

struct TodayScreen: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(SessionStore.self) private var session
  @Environment(TodayStore.self) private var store
  @State private var revealStart = VisitRequest<RevealStartFailure>()

  var body: some View {
    content
      .environment(\.revealStart, revealStart)
      .onVisitEnd { revealStart.leave() }
      .barTitleAfterHero(String(localized: title))
  }

  /// A visitor's Today is the app's front door, titled as main's `/start` is.
  private var title: LocalizedStringResource {
    session.state == .signedOut(sessionEnded: false) ? TodayTitle.visitor : TodayTitle.today
  }

  @ViewBuilder
  private var content: some View {
    switch session.state {
    case .signedOut(sessionEnded: true):
      // The plan is still in the account, so this leads back to it instead of a first goal built
      // again as a guest.
      SignInGate(sessionEnded: true)
        .described(
          by: LocalizedStringResource(
            "Your next lessons, reviews and practice for your goal.", table: "Today",
            comment: "What Today is for, above the way to log back in after a session ended")
        )
        .lonePage()
    case .signedOut(sessionEnded: false):
      // Signed out, Today is the app's front door, as main's home page is the web's.
      TodayStartGoal(isVisitor: true)
        .onAppear {
          UsageAnalytics.track(.homeViewed)
        }
    case .unavailable:
      AccountUnavailable()
    case .restoring, .signedIn:
      signedIn
        .loads(store.today, onboarding.resume)
    }
  }

  @ViewBuilder
  private var signedIn: some View {
    switch store.today.state {
    case .loaded(.goal(let view)):
      TodayGoalView(view: view)
        // Another goal draws fresh: open sheets and busy taps were the last one's.
        .id(view.goal.id)
    case .loaded(.noGoal):
      TodayStartGoal()
    case .loaded(.preparing(let goalID, let displayName)):
      TodayPreparing(goalID: goalID, displayName: displayName)
        .lonePage()
    case .loaded(.goalNotActive):
      if let summary = learner.summary.value {
        switch TodayRest(activeGoalID: summary.activeGoalID, goals: summary.goals) {
        case .startGoal:
          TodayStartGoal()
        case .finished(let goal), .paused(let goal):
          VStack(spacing: 0) {
            UnfinishedGoalPanel()
            TodayGoalPaused(goal: goal)
          }
          .lonePage()
        }
      } else {
        PageLoading()
      }
    case .failed(let error) where error != .unauthorized:
      PageLoadFailure {
        Label {
          Text("Today didn’t load", tableName: "Today", comment: "Today failed to load")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } description: {
        Text(
          "Check your connection and try again.", tableName: "Today",
          comment: "Today failed to load")
      } retry: {
        await store.today.refresh()
      }
    default:
      PageLoading()
    }
  }
}

/// A goal typed and not confirmed yet, on the web or here, comes back where it was left.
private struct TodayStartGoal: View {
  var isVisitor = false

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @State private var goal = SentGoal(words: "")
  @State private var composer = MaterialComposer()

  var body: some View {
    // The box keeps what's typed or pasted in it, and an open editor, as the lessons come and go.
    PaneBeside(paneEdge: .trailing, primaryShare: 0.55) {
      ZoonkList {
        GoalStartEntry(part: .lessons, goal: $goal, composer: composer)
      }
    } content: { isBeside in
      ZoonkList {
        TodayTitle(title: isVisitor ? TodayTitle.visitor : TodayTitle.today)
        resume
        if showsPractice {
          TodayPracticeSection(goalID: nil)
        }
        GoalStartEntry(
          part: isBeside ? .form : .whole, keepsTitle: hasExplanation || showsPractice,
          notesFreeStart: isVisitor || learner.summary.value?.identity.isAnonymous == true,
          goal: $goal, composer: composer)
      }
    }
    .loads(onboarding.resume, refreshable: false)
    .loadsSampleLessons()
    .onDisappear { composer.leave() }
  }

  private var showsPractice: Bool {
    guard let summary = learner.summary.value, summary.activeGoalID == nil else { return false }
    return summary.places.lessons || summary.places.readyMistakes > 0
  }

  private var hasExplanation: Bool {
    learner.summary.value?.openExplanations.isEmpty == false
  }

  @ViewBuilder
  private var resume: some View {
    if let explanation = learner.summary.value?.openExplanations.last {
      Section {
        Button {
          router.open(.explain(goalId: explanation.id))
        } label: {
          ListRow(
            Text(explanation.displayName),
            description: Text("Continue", tableName: "Today")
          ) {
            Image(systemName: "play")
          }
        }
        .tint(.primary)
        .currentRow()
      } header: {
        SectionTitle(Text("Quick explanation", tableName: "Today"))
      }
    }

    UnfinishedGoalSection()
  }
}

/// A goal card typed after the learner's newest goal and not confirmed yet, offered back where it
/// was left, so a learner who paused a goal to make room for it doesn't type it again.
struct UnfinishedGoalSection: View {
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    if let draft = onboarding.resume.value?.draft {
      Section {
        UnfinishedGoalCard(draft: draft)
      }
      // Main keeps it with the day's notice, a card's small gap under it.
      .sectionSpacing(12)
    }
  }
}

/// The same offer outside a list, leading a screen that has no day to show.
private struct UnfinishedGoalPanel: View {
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    if let draft = onboarding.resume.value?.draft {
      UnfinishedGoalCard(draft: draft)
        .padding(.horizontal, 16)
        .padding(.top, 8)
    }
  }
}

/// Main's `UnfinishedGoalNotice`: the goal's words, what's left, and Continue.
private struct UnfinishedGoalCard: View {
  @Environment(AppRouter.self) private var router

  let draft: OnboardingResume.Draft

  var body: some View {
    TodaySuggestionCard(mark: .symbol("pencil.line")) {
      VStack(alignment: .leading, spacing: 2) {
        Text(draft.prompt)
          .typeStyle(.body.weight(.medium))
          .lineLimit(2)

        Text(
          "You didn’t finish setting this up.", tableName: "Today",
          comment: "Under a goal the learner typed and didn't confirm"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }

      Button {
        router.open(.startGoal(draftId: draft.draftId))
      } label: {
        Text(
          "Continue", tableName: "Today",
          comment: "Opens the goal the learner typed and hasn't confirmed yet")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }
}

/// Main's `TodaySetup`: before a plan is revealed, Today offers lesson 1 by name or its strip, with
/// the lessons to try meanwhile, and never sends the learner back to questions.
private struct TodayPreparing: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PlanStore.self) private var plans
  @Environment(TodayStore.self) private var store
  @Environment(\.revealStart) private var revealStart

  let goalID: String
  let displayName: String

  var body: some View {
    let setup = onboarding.onboarding(goalID: goalID)
    // A made plan is shown once before Start: Today shows it, with "Tailor my plan" while questions
    // are left. It stays while its start ends the reveal and opens the step.
    let revealLeft =
      setup.value.map { $0.planReadiness.ready && !$0.planRevealed } == true
      || revealStart?.isRunning == true

    Group {
      if revealLeft, let view = setup.value {
        PlanStep(
          view: view,
          onTailor: { router.open(.goalSetup(goalId: view.goal.id, tailor: true)) })
      } else if let test = setup.value?.returningTest {
        setupLeft(
          title: Text(test.resultReady ? TestCopy.resultReady : TestCopy.resume),
          action: test.resultReady ? Text(TestCopy.seeResult) : Text(TestCopy.continueSetup))
      } else if let view = setup.value {
        GenerationFollower(
          generationID: view.generationId,
          kind: .curriculum,
          announces: false,
          readGenerationID: { [plans, goalID] in
            guard let token = plans.cache.session.authenticatedSession?.bearerToken else {
              return nil
            }

            return try? await plans.api.goalGenerationId(token: token, goalId: goalID)
          },
          restart: { [onboarding, goalID] in try await onboarding.writeGoal(goalID: goalID) },
          readResult: readUntilShown
        ) { run in
          FirstLessonPoll(run: run, read: view) { TodaySetupWait(view: view, run: $0) }
        }
      } else if case .failed = setup.state {
        GoalLoadFailure { await setup.refresh() }
      } else {
        PageLoading()
      }
    }
    .loads(setup, refreshable: false)
  }

  /// Main's `TodayTest`: a test left halfway leads back to it.
  private func setupLeft(title: Text, line: Text? = nil, action: Text) -> some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 6) {
          TitleBuddy()

          PageHeader(title)

          if let line {
            line
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
          }
        }
      }
    }
    .bottomBar {
      Button {
        router.open(.goalSetup(goalId: goalID))
      } label: {
        action
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// Reads Today and the goal's setup again once the plan is saved, every two seconds as main's
  /// `useRefreshUntilShown` does, until the first lessons or the plan's reveal replace this state.
  private func readUntilShown() async -> Bool {
    for _ in 0..<15 {
      async let today: Void = store.today.refresh()
      async let setup: Void = onboarding.onboarding(goalID: goalID).refresh()
      _ = await (today, setup)

      guard isStillPreparing else {
        return true
      }

      do {
        try await Task.sleep(for: .seconds(2))
      } catch {
        return true
      }
    }

    return false
  }

  private var isStillPreparing: Bool {
    guard case .preparing(goalID, _)? = store.today.value else {
      return false
    }

    let setup = onboarding.onboarding(goalID: goalID).value
    return setup.map { !$0.planReadiness.ready || $0.planRevealed } ?? true
  }
}

/// Main's `TodayPreparing`: lesson 1's strip, or lesson 1 ready with "Start lesson 1", and the
/// lessons to try while it's written. Nothing opens by itself.
private struct TodaySetupWait: View {
  let view: GoalOnboarding
  let run: FollowedRun

  @Environment(AppRouter.self) private var router
  @State private var openedReady: Bool?
  @State private var arrivedAt: Date?

  var body: some View {
    let firstLesson = run.wait.firstLesson(
      read: view.firstLesson.map { GenerationWait.FirstLesson($0.value1) },
      readGenerationID: view.generationId, generationID: run.id)
    let wait = SetupWait(firstLesson: firstLesson, plan: .none, stop: run.failure, tailor: false)
    let ready: GenerationWait.FirstLesson? =
      if case .lessonReady(let lesson) = wait { lesson } else { nil }

    ZoonkList {
      TodayTitle()

      if let ready {
        TodayLessonOne(lesson: ready)
      } else {
        Section {
          SetupStrip(wait: wait, goalKind: view.goal.kind, run: run, startLesson: start)
        }
        .listRowSeparator(.hidden)

        SampleLessonsSection(tried: .wait(goalId: view.goal.id))
      }
    }
    .bottomBar {
      if let ready {
        Button {
          start(ready)
        } label: {
          Text("Start lesson 1", tableName: "Onboarding")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .loadsSampleLessons(goalID: view.goal.id)
    .onAppear {
      if openedReady == nil { openedReady = ready != nil }
    }
    .onChange(of: ready != nil) { _, isReady in
      guard isReady, openedReady == false else { return }
      arrivedAt = .now
      announcePolitely(String(localized: QuestionWaitStrip.lessonReady))
    }
  }

  /// A press made before "Start lesson 1" could be seen was meant for what was there.
  private func start(_ lesson: GenerationWait.FirstLesson) {
    if let arrivedAt, Date.now.timeIntervalSince(arrivedAt) < 0.4 {
      return
    }

    router.open(.lesson(lessonId: lesson.id, goalId: view.goal.id))
  }
}

private struct TodayGoalPaused: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  /// Saved: the button stays busy until the day replaces this screen.
  @State private var resuming = VisitRequest<GoalStatusOutcome>()
  @State private var goalSwitch = VisitRequest<GoalSwitcher.Outcome>()

  let goal: LearnerGoal

  var body: some View {
    if goal.status == .completed {
      StateMessage {
        Label {
          Text(
            "You finished your \(goal.displayName) goal", tableName: "Today",
            comment: "Today for a finished goal")
        } icon: {
          Image(systemName: "flag.checkered")
        }
      }
      .bottomBar {
        newGoal(prominent: true)
      }
    } else {
      paused
    }
  }

  private var paused: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 6) {
          TitleBuddy(expression: .sleepy)

          PageHeader(
            LocalizedStringResource(
              "Paused", table: "Today",
              comment: "[status] Today's title while the learner's goal is paused."))
        }
      }
      .sectionSpacing(.compact)

      TodayPracticeSection(goalID: goal.id)
    }
    .bottomBar(note: failureNote) {
      if resuming.outcome == .limitReached, let summary = learner.summary.value {
        GoalSwitcher(
          request: goalSwitch, summary: summary, isCompact: false, maxTitleWidth: .infinity,
          activeOnly: true)
      } else {
        newGoal(prominent: false)
        BusyButton(isBusy: resuming.isRunning || resuming.outcome == .saved) {
          resume(goal)
        } label: {
          Text("Resume", tableName: "Today", comment: "Resumes the paused goal")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .onVisitEnd {
      resuming.leave()
      goalSwitch.leave()
    }
  }

  private var failureNote: BarNote? {
    switch resuming.outcome {
    case .limitReached:
      BarNote(GoalError.resumeLimit, reports: nil)
    case .saved, nil:
      nil
    case .failed:
      BarNote(
        LocalizedStringResource(
          "Couldn’t save. Check your connection and try again.", table: "Today",
          comment: "Resuming the goal failed"))
    }
  }

  @ViewBuilder
  private func newGoal(prominent: Bool) -> some View {
    let button = Button {
      router.open(.startGoal())
    } label: {
      Text("New goal", tableName: "Navigation")
    }

    if prominent {
      button.buttonStyle(.mainAction).keyboardShortcut(.defaultAction)
    } else {
      button.buttonStyle(.outline)
    }
  }

  private func resume(_ goal: LearnerGoal) {
    resuming.run { [plans] in
      switch await plans.setStatus(.active, goalId: goal.id) {
      case .done(let outcome): outcome
      case .failed: .failed
      case .obsolete: nil
      }
    }
  }
}

/// What Today offers when core says its goal isn't active (main's `TodayGoalPaused`).
enum TodayRest: Equatable {
  case finished(LearnerGoal)
  case paused(LearnerGoal)
  /// Today's goal is no longer among the learner's goals (archived): nothing is left to resume, so
  /// Today starts a goal as it does without one.
  case startGoal

  init(activeGoalID: String?, goals: [LearnerGoal]) {
    switch goals.first(where: { $0.id == activeGoalID }) {
    case .some(let goal) where goal.status == .completed:
      self = .finished(goal)
    case .some(let goal):
      self = .paused(goal)
    case nil:
      self = .startGoal
    }
  }
}

/// Main's `TodayPageHeader`: Today's title, on every state of the tab but a plan's reveal.
struct TodayTitle: View {
  var title = Self.today
  var supporting: Text?

  var body: some View {
    Section {
      PageHeader(title, supporting: supporting)
    }
    .sectionSpacing(0)
  }

  static let today = LocalizedStringResource("Today", table: "Today", comment: "Today tab's title")

  static let visitor = LocalizedStringResource("What’s your goal?", table: "Onboarding")
}

/// Main's `LessonOne` on Today before the plan: lesson 1 as the start of the line it leads into,
/// the way Today draws the lessons up next, its title and minutes under it.
private struct TodayLessonOne: View {
  let lesson: GenerationWait.FirstLesson

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 24) {
        StopsLine(
          stops: [.init(.later), .init(.later), .init(.later)], next: 0, state: .ready,
          runsOn: true, label: Text(verbatim: lesson.title)
        )
        .accessibilityHidden(true)
        // Capped at a phone's width, so on a wide screen its ring stays by the title's edge.
        .frame(maxWidth: 384, alignment: .leading)
        .padding(.top, 20)

        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: lesson.title)
            .typeStyle(.section)
            .accessibilityAddTraits(.isHeader)

          if let minutes = lesson.minutes {
            LessonOneFacts(minutes: minutes)
          }
        }
      }
    }
    .listRowSeparator(.hidden)
  }
}
