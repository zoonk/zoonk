import SwiftUI

extension EnvironmentValues {
  /// Lesson 1's "See plan" counted the plan seen: setup shows the plan.
  @Entry var revealsPlan = false
}

struct PlanStep: View {
  let view: GoalOnboarding
  var tailor = false
  /// The goal's run, which setup follows; nil where the plan is only revealed, as on Learn.
  var run: FollowedRun?
  var firstLesson: GenerationWait.FirstLesson?
  /// Main's "Tailor my plan": the questions and tests this goal still has, before its first lesson.
  var offersTailor = false
  var showsStagesLink = false

  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnStore.self) private var home
  @Environment(\.revealsPlan) private var revealsPlan
  @State private var shows: Shown?
  /// "See plan": "See your plan" is done on the press, so a first mission it finished plays its
  /// moment before the plan.
  @State private var seeing = VisitRequest<Bool>()

  private enum Shown {
    case plan
    case wait
  }

  var body: some View {
    let plan = plans.plan(goalId: view.goal.id)
    let read = plan.value?.plan
    let setup = read.map(wait)
    let facts = view.storyFacts(firstLesson: firstLesson)

    Group {
      if let read, shows == .plan {
        ShownPlan(
          view: view, plan: read, story: story, facts: facts, offersTailor: offersTailor,
          showsStagesLink: showsStagesLink)
      } else if read == nil, case .failed = plan.state {
        GoalLoadFailure { await plan.refresh() }
      } else if read == nil || shows == nil {
        StepLoading()
      } else if let read, let setup {
        PlanWaitView(
          view: view, run: shownRun, wait: setup, notice: read, story: story, storyFacts: facts,
          showsStagesLink: showsStagesLink,
          onSeePlan: seePlan, startLesson: startLesson)
      }
    }
    .onChange(of: setup, initial: true) { _, next in
      if shows == nil, let next {
        shows = next == .planReady ? .plan : .wait
      }
    }
    .onChange(of: revealsPlan && read?.ready == true, initial: true) { _, reveals in
      if reveals {
        shows = .plan
      }
    }
    .task(id: polls(read)) {
      guard polls(read) else { return }

      while !Task.isCancelled {
        do { try await Task.sleep(for: .seconds(3)) } catch { return }
        await plan.refresh()
      }
    }
    // The exam's documents can bring a question that comes before the plan.
    .onChange(of: polls(read)) { _, waits in
      guard !waits else { return }
      Task { await onboarding.onboarding(goalID: view.goal.id, tailor: tailor).refresh() }
    }
    .loads(plan, refreshable: false)
  }

  private var story: PlanStory {
    onboarding.story(
      goalID: view.goal.id, kind: LearnerGoal.Kind(rawValue: view.goal.kind.rawValue) ?? .learn)
  }

  private var shownRun: FollowedRun {
    run
      ?? FollowedRun(
        wait: GenerationWait(kind: .curriculum).started, failure: nil, isRestarting: false,
        retry: nil)
  }

  /// Main's `useRevealedPlan` poll: while the plan is built, its notice read, and the run hasn't
  /// stopped.
  private func polls(_ read: GoalPlan?) -> Bool {
    guard let read else { return false }
    return (!read.ready && run?.isStopped != true) || read.notice == .reading
  }

  private func wait(_ read: GoalPlan) -> SetupWait {
    SetupWait(
      firstLesson: firstLesson,
      plan: SetupWait.PlanReadiness(readingNotice: read.notice == .reading, ready: read.ready),
      stop: shownRun.failure,
      planRevealed: view.planRevealed,
      limit: run == nil ? nil : view.lessonLimit())
  }

  private func startLesson(_ lesson: GenerationWait.FirstLesson) {
    router.open(.lesson(lessonId: lesson.id, goalId: view.goal.id))
  }

  private func seePlan() {
    guard !seeing.isRunning else { return }

    seeing.run {
      let missions = try? await onboarding.markPlanRevealed(goalID: view.goal.id)
      home.show(missions)
      router.celebrate(missions)
      return true
    } then: { _ in
      shows = .plan
    }
  }
}

extension GoalOnboarding {
  /// Nil for a later goal: whoever has a plan already knows how one works. `firstLesson` is lesson 1 as
  /// its run named it after this was read.
  fileprivate func storyFacts(firstLesson: GenerationWait.FirstLesson?) -> PlanStoryFacts? {
    guard guide.firstGoal else { return nil }

    return PlanStoryFacts(
      firstLesson: firstLesson?.title ?? guide.lesson.title,
      subjects: examSubjects.map { $0.shortName ?? $0.name },
      worth: examWorth.map(ExamPage.SubjectWorth.init))
  }
}

/// Main's `PlanWait`. A first goal's wait for lesson 1 tells how the plan works, until the learner
/// skips it. Otherwise the goal's name, the buddy's line and the way to the plan, the step being
/// written filling its ring. While lesson 1 is written, "Play a lesson now" opens the lessons ready
/// to play; once it's ready, "Start lesson 1"; once the plan is, "See plan". Nothing moves on by
/// itself. No wait ends in a lesson 1 that a limit holds, so the bar has the way on.
private struct PlanWaitView: View {
  let view: GoalOnboarding
  let run: FollowedRun
  let wait: SetupWait
  let notice: GoalPlan
  let story: PlanStory
  let storyFacts: PlanStoryFacts?
  let showsStagesLink: Bool
  let onSeePlan: () -> Void
  let startLesson: (GenerationWait.FirstLesson) -> Void

  @Environment(GoalSetupFlow.self) private var flow: GoalSetupFlow?
  @Environment(SettingsStore.self) private var settings
  @State private var opened: SetupWait?
  @State private var arrivedAt: ContinuousClock.Instant?
  @State private var since = Date.now

  var body: some View {
    Group {
      if let facts, tellsStory {
        HowItWorks(
          story: story, facts: facts,
          wait: PlanStoryWait(
            isReady: isReady, arrives: wait.readyNews(opened: opened ?? wait) != nil,
            step: { date in steps(at: date).first(where: \.isNow) ?? .plan(state: .current) },
            ignoresPress: ignoresUnseenPress)
        ) {
          readyAction
        }
      } else {
        stepsWait
      }
    }
    .onboardingColumn()
    .onAppear {
      if self.opened == nil { self.opened = wait }
    }
    .onChange(of: wait.readyNews(opened: opened ?? wait)) { _, news in
      guard let news else { return }
      arrivedAt = .now
      announcePolitely(String(localized: news == .lessonOne ? .lessonOneReady : .planReady))
    }
    .measuresWait(
      surface: wait.isReadingNotice ? "examNotice" : "planWait", contentKind: "curriculum",
      isActive: Self.isWaiting(wait), goalID: view.goal.id, onboardingID: view.onboardingID
    )
    .loads(settings.allowance, refreshable: false)
  }

  /// What the story says of this goal; nil where it isn't told.
  private var facts: PlanStoryFacts? {
    switch wait {
    case .held, .stopped: nil
    case .lesson, .lessonReady, .plan, .planReady: storyFacts
    }
  }

  /// It opens by itself only over a lesson being written: one that's ready is the better way to see.
  private var tellsStory: Bool {
    if story.phase == .open { return true }
    guard story.phase == .new, case .lesson = opened ?? wait else { return false }
    return true
  }

  private var isReady: Bool {
    switch wait {
    case .lessonReady, .planReady: true
    case .held, .lesson, .plan, .stopped: false
    }
  }

  private var stepsWait: some View {
    TimelineView(.periodic(from: .now, by: 1)) { context in
      ZoonkList {
        StepHeader(title: Text(verbatim: view.goal.displayName), says: says)
        if showsStagesLink { AllStagesLink() }

        Section {
          GuideSteps(steps: steps(at: context.date))
        }
        .listRowSeparator(.hidden)

        if case .stopped(let failure) = wait {
          Section {
            WaitPanel {
              StoppedStrip(failure: failure, isActing: run.isRestarting, retry: run.retry)
            }
          }
          .listRowSeparator(.hidden)
        }
      }
    }
    .bottomBar {
      if facts != nil {
        Button {
          if !ignoresUnseenPress() { story.open() }
        } label: {
          Text(.howItWorks)
        }
        .quietAction()
      }

      switch wait {
      case .lessonReady, .planReady:
        readyAction
      case .held(let limit, _):
        if view.playsReady(settings.allowance.value) {
          PlayLessonNowButton(goalID: view.goal.id, isQuiet: true)
        } else {
          LimitLogIn(limit: limit)
        }

        LimitWayOn(limit: limit)
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
      case .lesson, .plan, .stopped:
        PlayLessonNowButton(goalID: view.goal.id)
      }
    }
  }

  @ViewBuilder private var readyAction: some View {
    switch wait {
    case .lessonReady(let lesson):
      Button {
        if !ignoresUnseenPress() { startLesson(lesson) }
      } label: {
        Text("Start lesson 1", tableName: "Onboarding")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    case .planReady:
      Button {
        if !ignoresUnseenPress() { onSeePlan() }
      } label: {
        Text(
          "See plan", tableName: "Onboarding",
          comment: "Leaves the plan's wait, once the plan is ready, for the plan")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    case .held, .lesson, .plan, .stopped:
      EmptyView()
    }
  }

  private var says: Text? {
    switch wait {
    case .stopped: nil
    case .held(let limit, _):
      Text(verbatim: limit.heldLessonLine)
    case .lesson:
      Text(OnboardingCopy.lessonOneTakesAWhile)
    case .lessonReady:
      Text(OnboardingCopy.tryLessonOne)
    case .plan:
      Text(
        "I’m choosing what comes after your first lesson.", tableName: "Onboarding",
        comment: "The buddy while the learner's plan is built after lesson 1")
    case .planReady:
      Text(
        "Let’s see what comes after your first lesson.", tableName: "Onboarding",
        comment: "The buddy once the learner's plan is ready")
    }
  }

  private func steps(at date: Date) -> [GuideStep] {
    let guide = view.guide
    let personalize: GuideStep? =
      switch guide.steps.first(where: { $0.key == .personalize })?.state {
      case nil: nil
      case .later: .questionsLater
      case .some: .personalize(guide, state: .done)
      }
    let writtenTitle = view.firstLesson?.value1.title

    let lesson: GuideStep
    let plan: GuideStep

    switch wait {
    case .lesson(let phase):
      let seconds = SetupWait.lessonOneSeconds(
        view.goal.kind, preparationMinutes: guide.lesson.preparationMinutes)
      let started = run.wait.runStartedAt ?? since
      let share = WaitEstimate.share(since: started, seconds: seconds, at: date)
      let minutes = WaitEstimate.minutesLeft(
        seconds: seconds, share: share, since: started, at: date)
      lesson = GuideStep(
        id: "lesson", state: .working, symbol: "book", title: lessonTitle(phase),
        detail: timeLeft(minutes), share: share, turns: minutes == nil, minutes: minutes)
      plan = .plan()
    case .lessonReady(let ready):
      lesson = GuideStep(
        id: "lesson", state: .current, symbol: "play", title: Text(verbatim: ready.title),
        detail: Text(OnboardingCopy.lessonOne))
      plan = .plan()
    case .held(_, let next):
      lesson = lessonRow(next?.title)
      plan = .plan()
    case .plan(let phase):
      let seconds = GenerationWait.usualSeconds(.curriculum)
      let started = run.wait.runStartedAt ?? since
      let share = run.wait.shownShare(at: date)
      let minutes = WaitEstimate.minutesLeft(
        seconds: seconds, share: share, since: started, at: date)
      lesson = lessonRow(writtenTitle)
      plan = GuideStep(
        id: "plan", state: .working, symbol: "map",
        title: phase == .notice ? noticeTitle : Text(SetupStrip<EmptyView>.building),
        detail: timeLeft(minutes), share: share, turns: minutes == nil, minutes: minutes)
    case .planReady:
      lesson = lessonRow(writtenTitle)
      plan = .plan(state: .current)
    case .stopped:
      lesson = lessonRow(writtenTitle)
      plan = .plan()
    }

    return [.goal(guide), personalize, lesson, plan].compactMap(\.self)
  }

  private func lessonRow(_ title: String?) -> GuideStep {
    GuideStep(
      id: "lesson", state: view.guide.state(.lesson) == .done ? .done : .todo, symbol: "book",
      title: title.map { Text(verbatim: $0) } ?? Text(OnboardingCopy.lessonOne))
  }

  private func lessonTitle(_ phase: SetupWait.LessonPhase) -> Text {
    phase == .notice ? noticeTitle : Text(LocalizedStringResource.writingLessonOne)
  }

  /// Past the usual time no number would be true, so the wait says that instead of nothing.
  private func timeLeft(_ minutes: Int?) -> Text {
    guard let minutes else {
      return Text("This is taking longer than usual.", tableName: "Mock")
    }

    return Text(
      "About \(studyDuration(minutes: minutes)) left", tableName: "Onboarding",
      comment: "How long the step being written has left, such as About 1 min left")
  }

  /// A press made before what came up could be seen was for what was there.
  private func ignoresUnseenPress() -> Bool {
    guard let arrivedAt else { return false }
    return flow?.ignoresArrivedPress(arrivedAt: arrivedAt) ?? SecondTap.cameUnseen(at: arrivedAt)
  }

  private var noticeTitle: Text {
    notice.examDate?.earlierNotice == true
      ? Text(
        "Reading the last edition’s official documents", tableName: "Onboarding",
        comment: "Title while the last edition of an exam's official documents is read")
      : Text(SetupStrip<EmptyView>.notice)
  }

  private static func isWaiting(_ wait: SetupWait) -> Bool {
    switch wait {
    case .held, .lessonReady, .planReady: false
    case .lesson, .plan, .stopped: true
    }
  }

}

extension LocalizedStringResource {
  static var planReady: LocalizedStringResource {
    LocalizedStringResource(
      "Your plan is ready", table: "Onboarding",
      comment: "Title of the plan's wait once the plan is ready")
  }
}

/// Main's `ShownPlan`: the plan, or the story of how it works while the learner who asked for it is
/// in it.
private struct ShownPlan: View {
  let view: GoalOnboarding
  let plan: GoalPlan
  let story: PlanStory
  let facts: PlanStoryFacts?
  let offersTailor: Bool
  let showsStagesLink: Bool

  @State private var asksHow = false

  var body: some View {
    if let facts, asksHow, story.phase == .open {
      HowItWorks(story: story, facts: facts)
        .onboardingColumn()
    } else {
      PlanReveal(
        view: view, plan: plan, offersTailor: offersTailor, showsStagesLink: showsStagesLink,
        openStory: facts == nil || story.phase == .closed(.told)
          ? nil
          : {
            story.open()
            asksHow = true
          })
    }
  }
}

/// Main's `RevealBody`: the plan's first set as a line of stops, "Your plan is ready", the set's
/// lessons with the one Start opens highlighted, and what the rest of the plan holds behind one row
/// (beside the column on a wide screen). Start reads what's next for the goal, the way Learn's does.
private struct PlanReveal: View {
  let view: GoalOnboarding
  let plan: GoalPlan
  let offersTailor: Bool
  let showsStagesLink: Bool
  /// Opens the story of how the plan works, for a learner who hasn't reached its end.
  let openStory: (() -> Void)?

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnStore.self) private var home
  @Environment(\.revealStart) private var hostedStart
  @State private var starting = VisitRequest<RevealStartFailure>()
  @State private var showsPath = false
  /// The first block this reveal showed, kept as its rows' states change.
  @State private var shownNext: GoalNext?

  var body: some View {
    let summaryGoal = learner.summary.value?.goals.first { $0.id == view.goal.id }
    let goal = view.revealGoal(summaryGoal: summaryGoal)
    let next = onboarding.revealNext(goalID: goal.id)
    let shown = GoalNext.keepingShown(shownNext, read: next.value)
    let first = RevealFirstSet(shown)
    let isReading = next.state == .idle || next.state == .loading
    let preparing = if case .preparing = shown { true } else { isReading }

    OnboardingPaneColumn {
      ZoonkList {
        RevealStructure(plan: plan, titled: true)
      }
    } content: { isBeside in
      ZoonkList {
        Section {
          VStack(alignment: .leading, spacing: 24) {
            // The plan is ready, so its next stop shows its own mark; a lesson still being written
            // says so on its row.
            if let first {
              UpNextLine(next: first.next, state: .ready)
            } else if preparing {
              StopsLine(
                stops: [.init(.later), .init(.later), .init(.later)], next: 0, state: .waiting,
                runsOn: true, label: Text(verbatim: "")
              )
              .accessibilityHidden(true)
            }

            RevealHeading(goalName: goal.displayName, preparing: preparing)
            if showsStagesLink { AllStagesLink() }
          }
        }
        .listRowSeparator(.hidden)

        if let first {
          RevealFirstSetSection(first: first, isBusy: start.isRunning) { begin(first) }
        }

        RevealMoreRows(
          plan: isBeside ? nil : plan, openPath: { showsPath = true }, openStory: openStory)

        if plan.notice == .usual {
          Section {
          } footer: {
            SectionFooter {
              Text(
                "This plan follows the exam’s usual structure while we finish reading its official documents. If they change your plan, you’ll decide on Learn.",
                tableName: "Onboarding",
                comment: "Under a plan revealed before its exam's official documents were read")
            }
          }
        }
      }
      .bottomBar(note: barNote) {
        action(isReading: isReading, first: first)
      }
    }
    .onChange(of: next.value, initial: true) { _, read in
      shownNext = GoalNext.keepingShown(shownNext, read: read)
    }
    .loads(next, refreshable: false)
    .task(id: summaryGoal?.rebuild) {
      await learner.followRebuild(goalID: goal.id)
    }
    .onDisappear {
      starting.leave()
    }
    .presentsSheet(isPresented: $showsPath) {
      DetailsSheet(
        title: Text("Your path", tableName: "Plan", comment: "Title of the plan's phases")
      ) {
        RevealStructure(plan: plan)
      }
    }
  }

  /// Learn and Plan keep the start when the reveal is shown there; setup's reveal keeps its own.
  private var start: VisitRequest<RevealStartFailure> {
    hostedStart ?? starting
  }

  /// Main's `RevealActions`: one way in, pinned under the plan. It waits for what's next, so it
  /// never offers Learn before it knows the first lesson.
  @ViewBuilder
  private func action(isReading: Bool, first: RevealFirstSet?) -> some View {
    if offersTailor {
      Button {
        router.open(.goalSetup(goalId: view.goal.id, tailor: true))
      } label: {
        Text(
          "Tailor my plan", tableName: "Onboarding",
          comment: "Opens the setup questions and tests the goal still has, from its revealed plan")
      }
      .quietAction()
      .disabled(start.isRunning)
    }

    BusyButton(isBusy: start.isRunning || isReading) {
      begin(first)
    } label: {
      if first == nil || first?.stop.status == .active {
        Text(
          "Continue", tableName: "Onboarding",
          comment: "Opens the plan's next lesson once its first one is under way")
      } else {
        Text(
          "Start", tableName: "Onboarding", comment: "[start-button] Opens the plan's first step")
      }
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private var barNote: BarNote? {
    switch start.outcome {
    case .save:
      return BarNote(.didntSave)
    case .open:
      return BarNote(
        LocalizedStringResource(
          "We couldn’t open this step. Try again.", table: "Home",
          comment: "Under a step of the day, or a mission, that didn't open"))
    case nil:
      return nil
    }
  }

  private func begin(_ first: RevealFirstSet?) {
    guard !start.isRunning else {
      return
    }

    let request = first.map { StopPlace($0.stop, goalID: view.goal.id) }
    let starter = RevealStarter(
      router: router,
      markRevealed: { [onboarding, goalID = view.goal.id] in
        try await onboarding.markPlanRevealed(goalID: goalID)
      },
      readLearn: { [home] in await home.learn.refresh() },
      open: { [home] in
        guard let request else { return .done(.learn) }
        return await home.start(request)
      })

    start.run { await starter.start(opens: request != nil) }
  }
}

extension GoalOnboarding {
  func revealGoal(summaryGoal: LearnerGoal?) -> LearnerGoal {
    let audience = summaryGoal.map(\.audience) ?? GoalAudience(goal.audience)

    return LearnerGoal(
      id: goal.id,
      kind: LearnerGoal.Kind(rawValue: goal.kind.rawValue) ?? .learn,
      language: goal.language,
      status: .active,
      targetDate: summaryGoal?.targetDate,
      displayName: goal.displayName, title: goal.title,
      audience: audience,
      rebuild: summaryGoal?.rebuild ?? GoalRebuild(rawValue: goal.rebuild.rawValue) ?? .none)
  }
}
