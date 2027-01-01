import SwiftUI

struct LearnScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var brands
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(SessionStore.self) private var session
  @Environment(LearnStore.self) private var store

  var body: some View {
    content
      .pageGoalSwitch()
      .hostsRevealStart()
      .barTitleAfterHero(String(localized: title))
      .fillsPageRoom(fillsRoom)
  }

  /// While it loads too, so the title over it starts on the edge the road will.
  private var fillsRoom: Bool {
    if case .signedOut = session.state { return false }
    switch store.learn.state {
    case .idle, .loading, .loaded(.goal): return true
    default: return false
    }
  }

  /// A visitor's Learn is the app's front door, titled as main's `/start` is.
  private var title: LocalizedStringResource {
    session.state == .signedOut(sessionEnded: false) ? LearnTitle.visitor : LearnTitle.learn
  }

  @ViewBuilder
  private var content: some View {
    switch session.state {
    case .signedOut(sessionEnded: true):
      // The plan is still in the account, so this leads back to it instead of a first goal built
      // again as a guest.
      SignInGate(ask: .logInAgain, page: .init(LearnTitle.learn))
    case .signedOut(sessionEnded: false):
      // Signed out, Learn is the app's front door, as main's home page is the web's.
      LearnStartGoal(isVisitor: true)
        .onAppear {
          UsageAnalytics.track(.homeViewed)
        }
    case .unavailable:
      AccountUnavailable()
    case .restoring, .signedIn:
      signedIn
        .loads(store.learn, onboarding.resume, brands.news)
    }
  }

  @ViewBuilder
  private var signedIn: some View {
    switch store.learn.state {
    case .loaded(.goal(let view)):
      let pick = router.pickedStageID.flatMap { id in
        view.stage?.id == id ? nil : store.stage(goalID: view.goal.id, id: id)
      }
      LearnGoalView(view: view, pick: pick)
        .id(view.goal.id)
        .loads(pick.map { [$0] } ?? [], refreshable: false)
    case .loaded(.noGoal):
      LearnStartGoal()
    case .loaded(.preparing(let goalID, let displayName)):
      LearnPreparing(goalID: goalID, displayName: displayName)
        .lonePage()
    case .loaded(.goalNotActive):
      if let summary = learner.summary.value {
        if let goal = summary.goals.first(where: { $0.id == summary.activeGoalID }) {
          VStack(spacing: 0) {
            UnfinishedGoalPanel()
            LearnGoalPaused(goal: goal)
          }
          .lonePage()
        } else {
          // An archived goal is no longer among the learner's goals, so nothing is left to resume.
          LearnStartGoal()
        }
      } else {
        PageLoading()
      }
    case .failed(let error) where error != .unauthorized:
      PageLoadFailure {
        Label {
          Text("Learn didn’t load", tableName: "Home", comment: "Learn failed to load")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } description: {
        Text(
          "Check your connection and try again.", tableName: "Home",
          comment: "Learn failed to load")
      } retry: {
        await store.learn.refresh()
      }
    default:
      PageLoading()
    }
  }
}

/// A goal typed and not confirmed yet, on the web or here, comes back where it was left.
private struct LearnStartGoal: View {
  var isVisitor = false

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PeopleStore.self) private var people
  @State private var showsPage = false
  @State private var step: PageStep?
  @Environment(SettingsStore.self) private var settings
  @State private var composer = MaterialComposer()
  @State private var goal = SentGoal(words: "")

  private var page: Resource<PageMission>? {
    !isVisitor && learner.summary.value?.identity.isAnonymous == false ? people.mission : nil
  }

  var body: some View {
    ZoonkList {
      LearnTitle(title: isVisitor ? LearnTitle.visitor : LearnTitle.learn)
      resume
      GoalStartEntry(
        keepsTitle: hasExplanation,
        notesFreeStart: isVisitor,
        goal: $goal, composer: composer, coveredBy: settings.allowance.value?.coveredBy)
      if let mission = page?.value, mission.next != nil {
        PageMissionRow(mission: mission) { showsPage = true }
      }
    }
    .lonePage()
    .loads(page.map { [$0] } ?? [], refreshable: false)
    .onChange(of: page?.value?.next) {
      if page?.value?.next == nil { showsPage = false }
    }
    .presentsSheet(isPresented: $showsPage) {
      if let step {
        self.step = nil
        router.open(.ownPage(step: step))
      }
    } content: {
      if let mission = page?.value {
        PageMissionSheet(mission: mission) {
          step = $0
          showsPage = false
        }
      }
    }
    .loads(onboarding.resume, settings.allowance, refreshable: false)
    .onDisappear { composer.leave() }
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
            description: Text("Continue", tableName: "Home")
          ) {
            Image(systemName: "play")
          }
          .disclosureChevron()
        }
        .tint(.primary)
        .currentRow()
      } header: {
        SectionTitle(Text("Quick explanation", tableName: "Home"))
      }
    }

    UnfinishedGoalSection()
  }
}

/// A goal typed after the learner's newest goal and not confirmed yet, offered back where it
/// was left, so a learner who paused a goal to make room for it doesn't type it again.
struct UnfinishedGoalSection: View {
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    if let draft = onboarding.resume.value?.draft {
      Section {
        UnfinishedGoalRow(draft: draft)
      }
      .sectionSpacing(12)
    }
  }
}

/// The same offer outside a list, leading a screen that has no day to show.
private struct UnfinishedGoalPanel: View {
  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    if let draft = onboarding.resume.value?.draft {
      UnfinishedGoalRow(draft: draft)
        .padding(.horizontal, 16)
        .padding(.top, 8)
    }
  }
}

private struct UnfinishedGoalRow: View {
  @Environment(AppRouter.self) private var router

  let draft: OnboardingResume.Draft

  var body: some View {
    Button {
      router.open(.startGoal(draftId: draft.draftId))
    } label: {
      LearnRow(
        title: Text(draft.prompt.labelCased()),
        description: Text(
          "You didn’t finish setting this up.", tableName: "Home",
          comment: "Under a goal the learner typed and didn't confirm")
      ) {
        RowSymbol("pencil.line")
      } value: {
        EmptyView()
      }
      .disclosureChevron()
    }.tint(.primary)
  }
}

/// Main's `LearnSetup`: before a plan is revealed, Learn offers lesson 1 by name or its strip, with
/// the lessons to try meanwhile, and never sends the learner back to questions.
private struct LearnPreparing: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PlanStore.self) private var plans
  @Environment(LearnStore.self) private var store
  @Environment(\.revealStart) private var revealStart

  let goalID: String
  let displayName: String

  var body: some View {
    let setup = onboarding.onboarding(goalID: goalID)
    // A made plan is shown once before Start: Learn shows it, with "Tailor my plan" while questions
    // are left. It stays while its start ends the reveal and opens the step.
    let revealLeft =
      setup.value.map { $0.planReadiness.ready && !$0.planRevealed } == true
      || revealStart?.keepsReveal == true

    Group {
      if let view = setup.value, !view.required.isEmpty {
        setupLeft(title: Text(verbatim: displayName), action: Text(TestCopy.continueSetup))
      } else if revealLeft, let view = setup.value {
        PlanStep(view: view, offersTailor: view.canTailor, showsStagesLink: true)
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
          FirstLessonPoll(run: run, read: view) {
            LearnSetupWait(view: view, run: $0, firstLesson: $1)
          }
        }
      } else if case .failed = setup.state {
        GoalLoadFailure { await setup.refresh() }
      } else {
        PageLoading()
      }
    }
    .loads(setup, refreshable: false)
    .onChange(of: setup.value?.required.isEmpty) { previous, empty in
      if previous == true, empty == false, router.tasks.isEmpty {
        router.open(.goalSetup(goalId: goalID))
      }
    }
  }

  private func setupLeft(title: Text, action: Text) -> some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 6) {
          TitleBuddy()

          PageHeader(title)
          AllStagesLink()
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

  /// Reads Learn and the goal's setup again once the plan is saved, every two seconds as main's
  /// `useRefreshUntilShown` does, until the first lessons or the plan's reveal replace this state.
  private func readUntilShown() async -> Bool {
    for _ in 0..<15 {
      async let home: Void = store.learn.refresh()
      async let setup: Void = onboarding.onboarding(goalID: goalID).refresh()
      _ = await (home, setup)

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
    guard case .preparing(goalID, _)? = store.learn.value else {
      return false
    }

    let setup = onboarding.onboarding(goalID: goalID).value
    return setup.map { !$0.planReadiness.ready || $0.planRevealed } ?? true
  }
}

/// Main's `HomePreparing`: lesson 1 as the cover, with its strip and "Play a lesson now" under it
/// while it's written, "Start" once it's ready, or a limit's way on while one holds it. Nothing opens
/// by itself.
private struct LearnSetupWait: View {
  let view: GoalOnboarding
  let run: FollowedRun
  let firstLesson: GenerationWait.FirstLesson?

  @Environment(AppRouter.self) private var router
  @Environment(SettingsStore.self) private var settings
  @State private var openedReady: Bool?
  @State private var arrivedAt: ContinuousClock.Instant?

  var body: some View {
    let limit = view.lessonLimit()
    let wait = SetupWait(
      firstLesson: firstLesson, plan: .none, stop: run.failure, limit: limit)
    let ready: GenerationWait.FirstLesson? =
      if case .lessonReady(let lesson) = wait { lesson } else { nil }
    let waits = ready == nil && limit == nil
    let cover = cover(ready ?? firstLesson, limit: limit)

    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 0) {
          LearnHeading { style in
            if cover == nil {
              Spacer(minLength: 0)
            } else {
              Text(OnboardingCopy.lessonOne)
                .typeStyle(style)
                .accessibilityAddTraits(.isHeader)
            }
          }

          if let cover {
            CoverShelf {
              NextCover(cover: cover) {
                if let ready {
                  Button {
                    start(ready)
                  } label: {
                    Text("Start", tableName: "Session")
                  }
                  // main-action-in-page -- The next lesson starts from under its picture.
                  .buttonStyle(.mainAction).keyboardShortcut(.defaultAction)
                } else if let limit {
                  HeldCoverActions(limit: limit)
                }
              }
            }
          }

          if waits {
            SetupStrip(wait: wait, goalKind: view.goal.kind, run: run, startLesson: start)
              .padding(.top, cover == nil ? 0 : 4)
          }
        }
      }.listRowSeparator(.hidden)
    }
    .bottomBar {
      if waits || (limit != nil && view.playsReady(settings.allowance.value)) {
        PlayLessonNowButton(goalID: view.goal.id)
      }
    }
    .loads(settings.allowance, refreshable: false)
    .fillsPageRoom()
    .onAppear {
      if openedReady == nil { openedReady = ready != nil }
    }
    .onChange(of: ready != nil) { _, isReady in
      guard isReady, openedReady == false else { return }
      arrivedAt = .now
      announcePolitely(String(localized: .lessonOneReady))
    }
  }

  /// Nil while nobody knows which lesson it is, unless a limit holds it anyway.
  private func cover(_ lesson: GenerationWait.FirstLesson?, limit: HelpLimit?) -> StudyCover? {
    let read = view.firstLesson?.value1
    let saved = read?.id == lesson?.id ? read : nil
    let unnamed = limit == nil ? nil : String(localized: OnboardingCopy.lessonOne)

    return (lesson?.title ?? unnamed).map { title in
      StudyCover(
        art: saved?.picture.map { .icon($0.url, held: limit != nil) }
          ?? .lesson(nil, held: limit != nil),
        title: title, line: limit?.heldLessonLine ?? saved?.line ?? "")
    }
  }

  /// A press made before "Start lesson 1" could be seen was meant for what was there.
  private func start(_ lesson: GenerationWait.FirstLesson) {
    guard !SecondTap.cameUnseen(at: arrivedAt) else { return }
    router.open(.lesson(lessonId: lesson.id, goalId: view.goal.id))
  }
}

private struct LearnGoalPaused: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  /// Saved: the button stays busy until the day replaces this screen.
  @State private var resuming = VisitRequest<GoalStatusOutcome>()
  @State private var goalSwitch = VisitRequest<GoalSwitcher.Outcome>()

  let goal: LearnerGoal

  var body: some View {
    if goal.status == .completed {
      EmptyPage(title: LearnTitle.learn) {
        EmptyMessage(
          title: Text(
            "You finished your \(goal.displayName) goal", tableName: "Home",
            comment: "Learn for a finished goal"),
          systemImage: "flag.checkered")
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
              "Paused", table: "Home",
              comment: "[status] Learn's title while the learner's goal is paused."))
          if goal.kind != .explain { AllStagesLink() }
        }
      }
      .sectionSpacing(.compact)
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
          Text("Resume", tableName: "Home", comment: "Resumes the paused goal")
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
          "Couldn’t save. Check your connection and try again.", table: "Home",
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

/// Main's `LearnPageHeader`: Learn's title, on every state of the tab but a plan's reveal.
struct LearnTitle: View {
  var title = Self.learn
  var supporting: Text?

  var body: some View {
    Section {
      PageHeader(title, supporting: supporting)
    }
  }

  static let learn = AppTab.learn.title

  static let visitor = LocalizedStringResource("What’s your goal?", table: "Onboarding")
}
