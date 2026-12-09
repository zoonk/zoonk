import SwiftUI

/// The reveal waits for the plan it reads, as main's does. An exam's plan first waits for research to
/// read its official documents, so the learner sees the plan they follow.
struct PlanStep: View {
  let view: GoalOnboarding
  let placement: RevealPlacement

  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PlanStore.self) private var plans
  /// Once the wait shows, reading the plan again never swaps it for a spinner.
  @State private var isWaiting = false

  private static var noticeCheck: Duration { .seconds(3) }

  var body: some View {
    let plan = plans.plan(goalId: view.goal.id)
    let read = plan.value?.plan
    let wait = Self.wait(read)

    PlanWaits(wait: wait) { holding in
      switch (plan.state, isWaiting) {
      case (.idle, false), (.loading, false):
        StepLoading()
      default:
        PlanBuilding(view: view, holding: holding, readResult: { await readUntilReady(plan) })
          .onAppear { isWaiting = true }
      }
    } notice: { holding in
      if let read {
        NoticeReadingView(
          document: read.examDocument, lastEdition: read.examDate?.earlierNotice ?? false,
          deck: onboarding.waitDeck(for: view), goalID: view.goal.id, next: .reveal,
          holding: holding)
      }
    } ready: {
      if let read {
        PlanReveal(view: view, plan: read, placement: placement)
      }
    }
    .taskThroughPush(id: wait) {
      guard wait == .readingNotice else {
        return
      }

      while true {
        do {
          try await Task.sleep(for: Self.noticeCheck)
        } catch {
          return
        }

        await plan.refresh()
      }
    }
    .loads(plan, refreshable: false)
  }

  /// Main's plan wait on the reveal: the build, then an exam's notice being read.
  private static func wait(_ plan: GoalPlan?) -> PlanWait? {
    guard let plan, plan.ready else {
      return .building
    }

    return plan.notice == .reading ? .readingNotice : nil
  }

  private func readUntilReady(_ plan: Resource<PlanRead>) async -> Bool {
    for attempt in 0..<5 {
      await plan.refresh()

      if plan.value?.plan.ready == true {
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

/// What the reveal waits for: the plan's build, then an exam's notice being read.
enum PlanWait: Equatable {
  case building
  case readingNotice
}

/// The plan's two waits: its build, then, for an exam, its notice being read. Each holds on its own:
/// playing on the build's doesn't hold the notice's after it.
struct PlanWaits<Building: View, Notice: View, Ready: View>: View {
  let wait: PlanWait?
  @ViewBuilder let building: (WaitHolding?) -> Building
  @ViewBuilder let notice: (WaitHolding?) -> Notice
  @ViewBuilder let ready: () -> Ready

  /// The notice's wait stays once the reading ends, for a learner still playing on it.
  @State private var readsNotice = false

  var body: some View {
    // A Group would give each wait its own `onChange`.
    ZStack {
      if wait == .readingNotice || (wait == nil && readsNotice) {
        hold(notice)
      } else {
        hold(building)
      }
    }
    .onChange(of: wait, initial: true) { _, wait in
      if let wait {
        readsNotice = wait == .readingNotice
      }
    }
  }

  private func hold<Wait: View>(_ wait: @escaping (WaitHolding?) -> Wait) -> some View {
    WaitHold(surface: .planWait, isReady: self.wait == nil, announcement: .planReady) { stage in
      switch stage {
      case .waiting(let holding): wait(holding)
      case .ready: ready()
      }
    }
  }
}

/// Where the plan's waits lead: the reveal.
enum PlanNext {
  case reveal

  /// The wait's title once the plan is ready, while a learner who played stays.
  var readyTitle: LocalizedStringResource { .planReady }

  /// Under the ready title while a learner who played stays.
  var readyDescription: LocalizedStringResource {
    LocalizedStringResource(
      "See it whenever you're ready.", table: "Onboarding",
      comment: "Under \"Your plan is ready\" when the plan shows next")
  }

  /// The bar's action once the plan is ready, for a learner who stayed.
  func ready(_ holding: WaitHolding) -> WaitReady {
    WaitReady(
      label: Text(
        "See plan", tableName: "Onboarding",
        comment: "Leaves the plan's wait, once the plan is ready, for the plan"),
      action: holding.moveOn)
  }
}

/// Main's plan wait while the plan is built, which both the reveal and the time question wait for:
/// the build as a strip over the quiz, lesson 1 written alongside it.
struct PlanBuilding: View {
  let view: GoalOnboarding
  var next = PlanNext.reveal
  var holding: WaitHolding?
  let readResult: () async -> Bool
  var onRunEnd: (() -> Void)?
  /// Set once asking the plan failed: shows that, with the way to ask again.
  var reconnect: (() -> Void)?

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding

  @Environment(\.scenePhase) private var scenePhase

  private struct LessonFollow: Equatable {
    let id: String?
    let active: Bool
  }

  private func followFirstLesson() async {
    let resource = onboarding.onboarding(goalID: view.goal.id)
    let deadline = ContinuousClock.now + .seconds(600)
    var failures = 0
    while ContinuousClock.now < deadline && failures < 3 && !Task.isCancelled {
      do { try await Task.sleep(for: .seconds(3)) } catch { return }
      let before = resource.revision
      await resource.refresh()
      failures = resource.revision == before ? failures + 1 : 0
      if resource.revision != before && resource.value?.firstLesson?.status != .writing {
        return
      }
    }
  }

  var body: some View {
    GenerationFollower(
      generationID: view.generationId,
      kind: .curriculum,
      readGenerationID: {
        let goal = onboarding.onboarding(goalID: view.goal.id)
        await goal.refresh()
        return goal.value?.generationId
      },
      restart: { try await onboarding.writeGoal(goalID: view.goal.id) },
      readResult: readResult,
      onRunEnd: onRunEnd
    ) { run in
      let firstLesson = run.wait.firstLesson(
        read: view.firstLesson.map(GenerationWait.FirstLesson.init),
        readGenerationID: view.generationId, generationID: run.id)
      let wait = holding == nil ? run.wait : run.wait.finished
      let failure = holding == nil ? run.failure : nil
      let stopped = holding == nil && run.isStopped
      let action = PlanBuildBarAction(stopped: stopped, firstLesson: firstLesson)
      let ready = barReady(action, run: run)

      WaitScreen(
        deck: deck(run),
        goalID: view.goal.id,
        progressTitle: Text(stopped ? stoppedTitle : title),
        ready: ready,
        library: ready == nil
          ? view.libraryCourse.map {
            WaitLibraryCourse(courseID: $0.courseId, title: $0.title)
          } : nil,
        ended: failure?.endsWait == true
      ) {
        if let failure {
          GenerationFailureNotice(failure: failure, isActing: run.isRestarting, act: run.retry)
        } else if let reconnect {
          GenerationFailureNotice(failure: .connection, act: reconnect)
        } else {
          WaitStatusStrip(
            label: Text(title), isDone: holding != nil, share: { wait.shownShare(at: $0) },
            firstLesson: firstLesson?.isDone == true ? nil : firstLesson)
        }
      } progress: {
        WaitHeading(
          title: Text(stopped ? stoppedTitle : title),
          description: Text(
            holding != nil
              ? next.readyDescription
              : run.isStopped
                ? LocalizedStringResource(
                  "Your answers are saved.", table: "Onboarding",
                  comment: "Shown when a goal's plan stopped building, over the way to try again")
                : LocalizedStringResource(
                  "We're choosing what to learn first and fitting it into your days. A new subject can take a minute or two.",
                  table: "Onboarding", comment: "Shown while a goal's plan is built")),
          buddy: stopped ? .think : nil)

        Section {
          GenerationTimeline(
            wait: wait, failure: failure, isActing: run.isRestarting, act: run.retry,
            retryInBar: action == .retry)
        }
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)

        if let reconnect {
          GenerationFailureSection(failure: .connection, act: reconnect)
        }

        if let firstLesson {
          FirstLessonSection(lesson: firstLesson, clockOffset: run.wait.clockOffset)
            .task(
              id: LessonFollow(
                id: run.id,
                active: (run.ended || run.isStopped) && !firstLesson.isReady
                  && !firstLesson.isStopped
                  && scenePhase == .active)
            ) {
              guard
                (run.ended || run.isStopped) && !firstLesson.isReady && !firstLesson.isStopped
                  && scenePhase == .active
              else { return }
              await followFirstLesson()
            }
        }
      }
    }
    .measuresWait(
      surface: "planWait", contentKind: "curriculum", goalID: view.goal.id,
      onboardingID: view.onboardingID)
  }

  private var stoppedTitle: LocalizedStringResource {
    LocalizedStringResource(
      "Building your plan stopped", table: "Onboarding",
      comment: "Title when a goal's plan stopped building, over the steps and Try again")
  }

  private func tryAgain(_ run: FollowedRun) -> WaitReady? {
    run.retry.map { retry in
      WaitReady(
        label: Text("Try again", tableName: "Onboarding", comment: "Starts a failed run again"),
        action: retry)
    }
  }

  private var title: LocalizedStringResource {
    holding == nil
      ? LocalizedStringResource(
        "Building your plan", table: "Onboarding", comment: "Title while a goal's plan is built")
      : next.readyTitle
  }

  /// Plan first when both are ready; lesson 1 first offers itself while the plan is still built.
  /// The run this wait follows has the last word on its deck: ready, or none coming once it stopped.
  private func deck(_ run: FollowedRun) -> WaitDeck {
    if let id = run.warmUpID {
      return WaitDeck(id: id)
    }

    var deck = onboarding.waitDeck(for: view)
    deck.isComing = deck.isComing && !run.isStopped
    return deck
  }

  private func barReady(_ action: PlanBuildBarAction, run: FollowedRun) -> WaitReady? {
    if let holding {
      return next.ready(holding)
    }

    if action == .retry {
      return tryAgain(run)
    }

    guard case .start(let lessonID) = action else {
      return nil
    }

    return WaitReady(
      note: LocalizedStringResource(
        "Your plan will be waiting when you finish.", table: "Onboarding",
        comment: "Over Start, while the plan is still built"),
      label: Text("Start lesson 1", tableName: "Onboarding")
    ) {
      router.open(.lesson(lessonId: lessonID))
    }
  }
}

enum PlanBuildBarAction: Equatable, Sendable {
  case start(String)
  case retry
  case none

  init(stopped: Bool, firstLesson: GenerationWait.FirstLesson?) {
    if let firstLesson, firstLesson.isReady, !firstLesson.isDone {
      self = .start(firstLesson.id)
    } else {
      self = stopped ? .retry : .none
    }
  }
}

extension GenerationWait.FirstLesson {
  init(_ read: Components.Schemas.PathOnboarding.FirstLessonPayload) {
    self.init(
      id: read.id, title: read.title, isReady: read.status == .ready || read.status == .done,
      isDone: read.status == .done, isStopped: read.status == .stopped
    )
  }
}

extension LocalizedStringResource {
  static var planReady: LocalizedStringResource {
    LocalizedStringResource(
      "Your plan is ready", table: "Onboarding",
      comment: "Title of the plan's wait once the plan is ready, for a learner still playing")
  }
}

/// Main's `RevealNoticeDay`: research found the exam's day after the plan was built, or the month
/// the learner named has no sitting; the plan keeps its date until the learner switches.
private struct RevealNoticeDay: View {
  @Environment(PlanStore.self) private var plans
  @Binding var isSaving: Bool
  @Binding var failed: Bool

  let goalID: String
  let plan: GoalPlan

  var body: some View {
    if plan.notice != .usual, let examDate = plan.examDate {
      if let noticeDay = examDate.noticeDay {
        Section {
          planNoticeDayText(noticeDay)

          BusyButton(isBusy: isSaving, isRow: true) {
            use(noticeDay.date)
          } label: {
            Text("Use this date", tableName: "Plan", comment: "Takes the notice's day as the date")
          }

          failure
        }
      } else if let noSitting = examDate.noSitting {
        let month = PlanDate.longText(noSitting.month, month: true)
        Section {
          Text(
            "No exam date in \(month)", tableName: "Exam",
            comment: "An exam with no sitting in the learner's month")

          ForEach(noSitting.closest, id: \.self) { closest in
            if studyDate(closest) != nil {
              Button {
                use(closest)
              } label: {
                Text(
                  "Use \(PlanDate.format(closest, .sentence, today: PlanDate.today()))",
                  tableName: "Exam",
                  comment: "[date-button] Moves the plan to one of the closest sittings")
              }
            }
          }

          failure
        }
        .disabled(isSaving)
      }
    }
  }

  @ViewBuilder
  private var failure: some View {
    if failed {
      FailureLine(
        message: LocalizedStringResource(
          "That didn't go through. Try again in a moment.", table: "Exam",
          comment: "Changing the date failed"))
    }
  }

  private func use(_ date: String) {
    isSaving = true
    failed = false

    Task {
      switch await plans.change(goalId: goalID, edits: [.examDate(date)]) {
      case .done(.applied), .done(.saved), .done(.undone), .done(.unchanged), .obsolete: break
      case .done(.invalid), .failed: failed = true
      }

      isSaving = false
    }
  }
}

/// Main's `NoticeReading`; `lastEdition` while the next edition's documents aren't out, so the plan
/// follows the last one's.
struct NoticeReadingView: View {
  let document: ExamDocument
  let lastEdition: Bool
  /// The goal's run, which reports its warm-up deck.
  let deck: WaitDeck
  let goalID: String
  let next: PlanNext
  let holding: WaitHolding?
  /// Set once asking the plan failed: shows that, with the way to ask again.
  var reconnect: (() -> Void)?

  @State private var since = Date.now

  /// Reading a notice and fitting it into the plan usually takes about four minutes, after the plan
  /// built from the learner's answers.
  private static let readingSeconds = 240.0
  private static let planBuilt = 0.4

  var body: some View {
    WaitScreen(
      deck: deck, goalID: goalID,
      progressTitle: title, ready: holding.map(next.ready)
    ) {
      if let reconnect {
        GenerationFailureNotice(failure: .connection, act: reconnect)
      } else {
        WaitStatusStrip(label: title, isDone: holding != nil, share: share(at:))
      }
    } progress: {
      WaitHeading(title: title, description: description)

      Section {
        LabeledContent {
          done
        } label: {
          Text(
            "Your plan, from what you told us", tableName: "Onboarding",
            comment: "The done step while an exam's official documents are read")
        }

        LabeledContent {
          if holding == nil {
            ProgressView()
          } else {
            done
          }
        } label: {
          Text(
            "Reading the official documents", tableName: "Onboarding",
            comment: "The step going while an exam's official documents are read")
        }
      }

      if let reconnect {
        GenerationFailureSection(failure: .connection, act: reconnect)
      }
    }
    .measuresWait(surface: "examNotice", contentKind: "curriculum", goalID: goalID)
  }

  /// Main's `useNoticeProgress`: from the plan built toward the end over the reading's usual time.
  private func share(at date: Date) -> Double {
    let elapsed = max(0, date.timeIntervalSince(since))
    return Self.planBuilt + (0.97 - Self.planBuilt)
      * (1 - exp(-elapsed / (Self.readingSeconds / 2)))
  }

  private var done: some View {
    Image(systemName: "checkmark")
      .fontWeight(.semibold)
      .foregroundStyle(.success)
      .accessibilityLabel(
        Text(
          "Done", tableName: "Onboarding", comment: "[completion-status] A finished step of a wait")
      )
  }

  private var title: Text {
    guard holding == nil else {
      return Text(next.readyTitle)
    }

    return lastEdition
      ? Text(
        "Reading the last edition's official documents", tableName: "Onboarding",
        comment: "Title while the last edition of an exam's official documents is read")
      : Text(
        "Reading the exam's official documents", tableName: "Onboarding",
        comment: "Title while an exam's official documents are read")
  }

  private var description: Text {
    if holding != nil {
      return Text(next.readyDescription)
    }

    if lastEdition {
      return Text(
        "The next edition's documents aren't out yet, so your plan follows the last one's subjects and topics. We'll tell you when the new ones are out. This usually takes a few minutes.",
        tableName: "Onboarding", comment: "While the last edition of an exam's documents is read")
    }

    switch document {
    case .notice:
      return Text(
        "Your plan will follow the exam's subjects, topics and dates. This usually takes a few minutes.",
        tableName: "Onboarding", comment: "While an exam's public notice is read")
    case .guide:
      return Text(
        "Your plan will follow the official guide's parts, topics and dates. This usually takes a few minutes.",
        tableName: "Onboarding", comment: "While a language certificate's official guide is read")
    }
  }
}

/// Main's `RevealBody`: the plan's first set as a line of stops, "Your plan is ready" with the
/// goal's name, the set's lessons with the one Start opens highlighted, and what the rest of the
/// plan holds behind one row (beside the column on a wide screen). Start reads what's next for the
/// goal, the way Today's does.
private struct PlanReveal: View {
  let view: GoalOnboarding
  let plan: GoalPlan
  let placement: RevealPlacement

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(PlanStore.self) private var plans
  @Environment(TodayStore.self) private var today
  @Environment(\.revealStart) private var hostedStart
  @State private var starting = VisitRequest<RevealStartFailure>()
  @State private var open = Set<String>()
  @State private var showsPath = false
  @State private var isChangingDate = false
  @State private var dateChangeFailed = false

  var body: some View {
    let summaryGoal = learner.summary.value?.goals.first { $0.id == view.goal.id }
    let goal = view.revealGoal(summaryGoal: summaryGoal)
    let next = onboarding.revealNext(goalID: goal.id)
    let syllabus = plans.syllabus(goalId: goal.id)
    let context = PlanContext(goal: goal, plan: plan, adjust: { _ in }, show: { _ in })
    let first = RevealFirstSet(next.value)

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
                .revealLineRoom()
            } else if case .preparing = next.value {
              StopsLine(
                stops: [.init(.later), .init(.later), .init(.later)], next: 0, state: .waiting,
                runsOn: true, label: Text(verbatim: "")
              )
              .accessibilityHidden(true)
              .revealLineRoom()
            }

            RevealHeading(
              goalName: goal.displayName, placement: placement, preparing: first == nil)
          }
        }
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)

        RevealNoticeDay(
          isSaving: $isChangingDate, failed: $dateChangeFailed, goalID: goal.id, plan: plan)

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
                "This plan follows the exam's usual structure while we finish reading its official documents. If they change your plan, you'll decide on Today.",
                tableName: "Onboarding",
                comment: "Under a plan revealed before its exam's official documents were read")
            }
          }
        }
      }
      .bottomBar(note: barNote) { action(next: next, first: first) }
    }
    .loads(next, syllabus, refreshable: false)
    .task(id: summaryGoal?.planRebuild) {
      await learner.followRebuild(goalID: goal.id)
    }
    .onDisappear {
      starting.leave()
    }
    .sheet(isPresented: $showsPath) {
      NavigationStack {
        ZoonkList {
          RevealStructure(context: context, syllabus: syllabus, open: $open, titled: false)
        }
        .navigationTitle(
          Text("Your path", tableName: "Plan", comment: "Title of the plan's phases")
        )
        .toolbarTitleDisplayMode(.inline)
        .sheetClose { showsPath = false }
      }
      .presentationDetents([.medium, .large])
      .zoonkSheet()
    }
  }

  /// Today keeps the start when the reveal is shown there; setup's reveal keeps its own.
  private var start: VisitRequest<RevealStartFailure> {
    hostedStart ?? starting
  }

  /// Main's `RevealActions`: one way in, pinned under the plan. It waits for what's next, so it
  /// never offers Today before it knows the first lesson.
  private func action(next: Resource<GoalNext>, first: RevealFirstSet?) -> some View {
    let isReading = next.state == .idle || next.state == .loading

    return BusyButton(isBusy: start.isRunning || isReading) {
      begin(first)
    } label: {
      if first?.stop.status == .active {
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
          "That didn't save. Try again.", table: "Onboarding",
          comment: "A change couldn't be saved"))
    case .open:
      return BarNote(
        LocalizedStringResource(
          "We couldn't open this step. Try again.", table: "Today",
          comment: "Under a step of the day, or a mission, that didn't open"))
    case nil:
      guard learner.summary.value?.identity.isAnonymous == true else { return nil }

      return BarNote(
        LocalizedStringResource(
          "Save your plan so it's here next time.", table: "Onboarding",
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

extension View {
  /// Main's reveal holds its line of stops in a room of its own height, right under the header.
  fileprivate func revealLineRoom() -> some View {
    frame(minHeight: 160)
  }
}
