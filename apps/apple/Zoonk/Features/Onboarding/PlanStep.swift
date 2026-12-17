import SwiftUI

/// The reveal waits for the plan it reads, as main's does. A plan ready as this opens shows at once;
/// one that gets ready here waits for the learner's "See plan". Until then, lesson 1 comes first.
struct PlanStep: View {
  let view: GoalOnboarding
  /// The goal's run, which setup follows; nil where the plan is only revealed, as on Today.
  var run: FollowedRun?
  var firstLesson: GenerationWait.FirstLesson?
  var tailor = false
  /// Opens every question still left: the learner wants to tailor the plan before Start.
  var onTailor: (() -> Void)?

  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @Environment(GoalSetupFlow.self) private var flow: GoalSetupFlow?
  @State private var shows: Shown?

  private enum Shown {
    case plan
    case wait
  }

  private struct Poll: Equatable {
    let active: Bool
  }

  var body: some View {
    let plan = plans.plan(goalId: view.goal.id)
    let read = plan.value?.plan

    Group {
      if let read, shows == .plan {
        PlanReveal(view: view, plan: read, onTailor: view.canTailor ? onTailor : nil)
      } else if read == nil, case .failed = plan.state {
        GoalLoadFailure { await plan.refresh() }
      } else if read == nil || shows == nil {
        StepLoading()
      } else if let read {
        PlanWaitView(
          view: view, run: shownRun, wait: wait(read), notice: read,
          onSeePlan: { shows = .plan }, startLesson: startLesson)
      }
    }
    .onChange(of: read.map(Self.isDone), initial: true) { _, done in
      if shows == nil, let done {
        shows = done ? .plan : .wait
      }
    }
    .task(id: Poll(active: polls(read))) {
      guard polls(read) else { return }

      while !Task.isCancelled {
        do { try await Task.sleep(for: .seconds(3)) } catch { return }
        await plan.refresh()
      }
    }
    .loads(plan, refreshable: false)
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

  private static func isDone(_ plan: GoalPlan) -> Bool {
    plan.ready && plan.notice != .reading
  }

  private func wait(_ read: GoalPlan) -> SetupWait {
    let stop: GenerationFailure? =
      if read.ready { shownRun.isStopped ? shownRun.failure : nil } else { shownRun.failure }

    return SetupWait(
      firstLesson: firstLesson,
      plan: SetupWait.PlanReadiness(readingNotice: read.notice == .reading, ready: read.ready),
      stop: stop, tailor: tailor)
  }

  private func startLesson(_ lesson: GenerationWait.FirstLesson) {
    router.open(.lesson(lessonId: lesson.id))
  }
}

/// Main's `PlanWait`: the strip over the lessons to try, and the wait's own progress where none can
/// be tried, or once lesson 1 is all there is to show. Nothing moves on by itself.
private struct PlanWaitView: View {
  let view: GoalOnboarding
  let run: FollowedRun
  let wait: SetupWait
  let notice: GoalPlan
  let onSeePlan: () -> Void
  let startLesson: (GenerationWait.FirstLesson) -> Void

  @Environment(GoalSetupFlow.self) private var flow: GoalSetupFlow?
  @State private var opened: SetupWait?
  @State private var arrivedAt: ContinuousClock.Instant?
  @State private var since = Date.now

  private static let readingSeconds = 240.0
  private static let planBuilt = 0.4

  var body: some View {
    let opened = opened ?? wait
    let arrives = !Self.sameKind(wait, opened)

    WaitScreen(
      subject: view.subject, except: view.waitingGoal, tried: .wait(goalId: view.goal.id),
      showsLessons: !Self.isLessonReady(opened), stepsTitle: title, ready: ready
    ) {
      SetupStrip(
        wait: wait, goalKind: view.goal.kind, run: run, arrives: arrives,
        noticeTitle: noticeTitle, startLesson: press(startLesson))
    } progress: {
      StepHeader(subject: view.subject, title: title, description: description)

      Section {
        switch wait {
        case .lesson, .plan:
          if wait.isReadingNotice {
            TimelineView(.periodic(from: .now, by: 1)) { context in
              GenerationMeter(
                label: title, share: noticeShare(at: context.date),
                weights: [Self.readingSeconds / (1 - Self.planBuilt)], states: [.working])
            }
          } else {
            GenerationTimeline(
              wait: run.wait, failure: run.failure, isActing: run.isRestarting, act: run.retry)
          }
        case .lessonReady, .stopped:
          SetupStrip(
            wait: wait, goalKind: view.goal.kind, run: run, arrives: arrives,
            noticeTitle: noticeTitle, startLesson: press(startLesson))
        case .planReady:
          EmptyView()
        }
      }
      .listRowSeparator(.hidden)
    }
    .onAppear {
      if self.opened == nil { self.opened = wait }
    }
    .onChange(of: Self.isReady(wait)) { _, isReady in
      guard isReady else { return }
      arrivedAt = .now
      announcePolitely(String(localized: Self.isLessonReady(wait) ? Self.lessonReady : .planReady))
    }
    .measuresWait(
      surface: wait.isReadingNotice ? "examNotice" : "planWait", contentKind: "curriculum",
      isActive: !Self.isReady(wait), goalID: view.goal.id, onboardingID: view.onboardingID)
  }

  /// A press made before what came up could be seen was for what was there.
  private func press<Value>(_ action: @escaping (Value) -> Void) -> (Value) -> Void {
    { value in
      if let arrivedAt, flow?.ignoresArrivedPress(arrivedAt: arrivedAt) ?? false {
        return
      }
      action(value)
    }
  }

  private var ready: WaitReady? {
    switch wait {
    case .lessonReady(let lesson):
      WaitReady(label: Text("Start lesson 1", tableName: "Onboarding")) {
        press(startLesson)(lesson)
      }
    case .planReady:
      WaitReady(
        label: Text(
          "See plan", tableName: "Onboarding",
          comment: "Leaves the plan's wait, once the plan is ready, for the plan")
      ) {
        press { (_: Void) in onSeePlan() }(())
      }
    default:
      nil
    }
  }

  private var title: Text {
    switch wait {
    case .lesson:
      wait.isReadingNotice
        ? noticeTitle
        : Text(
          "Getting lesson 1 ready", tableName: "Onboarding",
          comment: "The strip over a wait while the learner's first lesson is prepared")
    case .lessonReady:
      Text(QuestionWaitStrip.lessonReady)
    case .plan:
      wait.isReadingNotice ? noticeTitle : Text(SetupStrip<EmptyView>.building)
    case .planReady:
      Text(LocalizedStringResource.planReady)
    case .stopped:
      Text(
        "Building your plan stopped", tableName: "Onboarding",
        comment: "Title when a goal's plan stopped building, over the steps and Try again")
    }
  }

  private var noticeTitle: Text {
    notice.examDate?.earlierNotice == true
      ? Text(
        "Reading the last edition’s official documents", tableName: "Onboarding",
        comment: "Title while the last edition of an exam's official documents is read")
      : Text(SetupStrip<EmptyView>.notice)
  }

  /// Main's `NoticeWords`, while an exam's documents are read.
  private var description: Text? {
    guard wait.isReadingNotice else { return nil }

    if notice.examDate?.earlierNotice == true {
      return Text(
        "The next edition’s documents aren’t out yet, so your plan follows the last one’s subjects and topics. We’ll tell you when the new ones are out.",
        tableName: "Onboarding", comment: "While the last edition of an exam's documents is read")
    }

    switch notice.examDocument {
    case .notice:
      return Text(
        "Your plan will follow the exam’s subjects, topics and dates.",
        tableName: "Onboarding", comment: "While an exam's public notice is read")
    case .guide:
      return Text(
        "Your plan will follow the official guide’s parts, topics and dates.",
        tableName: "Onboarding", comment: "While a language certificate's official guide is read")
    }
  }

  /// Main's `useNoticeProgress`: from the plan built toward the end over the reading's usual time.
  private func noticeShare(at date: Date) -> Double {
    let elapsed = max(0, date.timeIntervalSince(since))
    return Self.planBuilt + (0.97 - Self.planBuilt)
      * (1 - exp(-elapsed / (Self.readingSeconds / 2)))
  }

  private static func isReady(_ wait: SetupWait) -> Bool {
    switch wait {
    case .lessonReady, .planReady: true
    default: false
    }
  }

  private static func isLessonReady(_ wait: SetupWait) -> Bool {
    if case .lessonReady = wait { true } else { false }
  }

  private static func sameKind(_ a: SetupWait, _ b: SetupWait) -> Bool {
    switch (a, b) {
    case (.lesson, .lesson), (.lessonReady, .lessonReady), (.plan, .plan),
      (.planReady, .planReady), (.stopped, .stopped):
      true
    default: false
    }
  }

  static var lessonReady: LocalizedStringResource { QuestionWaitStrip.lessonReady }
}

extension LocalizedStringResource {
  static var planReady: LocalizedStringResource {
    LocalizedStringResource(
      "Your plan is ready", table: "Onboarding",
      comment: "Title of the plan's wait once the plan is ready")
  }
}

/// Main's `RevealBody`: the plan's first set as a line of stops, "Your plan is ready", the set's
/// lessons with the one Start opens highlighted, and what the rest of the plan holds behind one row
/// (beside the column on a wide screen). Start reads what's next for the goal, the way Today's does.
private struct PlanReveal: View {
  let view: GoalOnboarding
  let plan: GoalPlan
  /// While questions are left: they sit behind "Tailor my plan" beside Start, until Start.
  var onTailor: (() -> Void)?

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PlanStore.self) private var plans
  @Environment(TodayStore.self) private var today
  @Environment(\.revealStart) private var hostedStart
  @State private var starting = VisitRequest<RevealStartFailure>()
  @State private var open: Set<String>?
  @State private var showsPath = false

  var body: some View {
    let summaryGoal = learner.summary.value?.goals.first { $0.id == view.goal.id }
    let goal = view.revealGoal(summaryGoal: summaryGoal)
    let next = onboarding.revealNext(goalID: goal.id)
    let syllabus = plans.syllabus(goalId: goal.id)
    let context = PlanContext(goal: goal, plan: plan, adjust: { _ in }, show: { _ in })
    let first = RevealFirstSet(next.value)
    let isReading = next.state == .idle || next.state == .loading
    let preparing = if case .preparing = next.value { true } else { isReading }

    OnboardingPaneColumn {
      ZoonkList {
        RevealStructure(context: context, syllabus: syllabus, open: $open, titled: true)
      }
    } content: { isBeside in
      ZoonkList {
        Section {
          VStack(alignment: .leading, spacing: 24) {
            if let first {
              UpNextLine(next: first.next, state: first.stop.wait == .writing ? .waiting : .ready)
            } else if preparing {
              StopsLine(
                stops: [.init(.later), .init(.later), .init(.later)], next: 0, state: .waiting,
                runsOn: true, label: Text(verbatim: "")
              )
              .accessibilityHidden(true)
            }

            RevealHeading(
              goalName: goal.displayName, preparing: preparing)
          }
        }
        .listRowSeparator(.hidden)

        if let first {
          RevealFirstSetSection(first: first, isBusy: start.isRunning) { begin(first) }
        }

        if !isBeside {
          RevealPathRow(context: context, syllabus: syllabus) { showsPath = true }
        }

        if plan.notice == .usual {
          Section {
          } footer: {
            SectionFooter {
              Text(
                "This plan follows the exam’s usual structure while we finish reading its official documents. If they change your plan, you’ll decide on Today.",
                tableName: "Onboarding",
                comment: "Under a plan revealed before its exam's official documents were read")
            }
          }
        }
      }
      .bottomBar(note: barNote) {
        if let onTailor, !start.isRunning {
          Button(action: onTailor) {
            Text(
              "Tailor my plan", tableName: "Onboarding",
              comment: "Beside the plan's Start: opens the setup questions still left")
          }
          .buttonStyle(.outline)
        }

        action(isReading: isReading, first: first)
      }
    }
    .loads(next, syllabus, refreshable: false)
    .task(id: summaryGoal?.planRebuild) {
      await learner.followRebuild(goalID: goal.id)
    }
    .onDisappear {
      starting.leave()
    }
    .sheet(isPresented: $showsPath) {
      DetailsSheet(
        title: Text("Your path", tableName: "Plan", comment: "Title of the plan's phases")
      ) {
        RevealStructure(context: context, syllabus: syllabus, open: $open)
      }
    }
  }

  /// Today keeps the start when the reveal is shown there; setup's reveal keeps its own.
  private var start: VisitRequest<RevealStartFailure> {
    hostedStart ?? starting
  }

  /// Main's `RevealActions`: one way in, pinned under the plan. It waits for what's next, so it
  /// never offers Today before it knows the first lesson.
  private func action(isReading: Bool, first: RevealFirstSet?) -> some View {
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

  /// What a tap couldn't do, or, for a guest, that the plan isn't saved yet.
  private var barNote: BarNote? {
    switch start.outcome {
    case .save:
      return BarNote(
        LocalizedStringResource(
          "That didn’t save. Try again.", table: "Onboarding",
          comment: "A change couldn't be saved"))
    case .open:
      return BarNote(
        LocalizedStringResource(
          "We couldn’t open this step. Try again.", table: "Today",
          comment: "Under a step of the day, or a mission, that didn't open"))
    case nil:
      guard learner.summary.value?.identity.isAnonymous == true else { return nil }

      return BarNote(
        LocalizedStringResource(
          "Save your plan so it’s here next time.", table: "Onboarding",
          comment: "A guest's plan isn't saved to an account yet"),
        tone: .status,
        action: BarNote.Action(
          label: Text(
            "Create a free account", tableName: "Onboarding",
            comment: "Opens sign-up from the plan"),
          perform: { router.present(.signIn) }))
    }
  }

  private func begin(_ first: RevealFirstSet?) {
    guard !start.isRunning else {
      return
    }

    let request = first.map { StopRequest($0.stop, in: $0.next, goalID: view.goal.id) }
    let starter = RevealStarter(
      router: router,
      markRevealed: { [onboarding, goalID = view.goal.id] in
        try await onboarding.markPlanRevealed(goalID: goalID)
      },
      readToday: { [today] in await today.today.refresh() },
      open: { [today] in
        guard let request else { return .done(.today) }
        return await today.start(request)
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
      audience: audience)
  }
}
