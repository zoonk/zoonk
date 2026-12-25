import SwiftUI

struct UpNextScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(ExamStore.self) private var exam
  @Environment(PlanStore.self) private var plans
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today
  @Environment(\.scenePhase) private var scenePhase

  let goalID: String
  let read: StudyNext
  var stopKey: String?
  var story: StoryEnd?
  /// The cap the task's completion said holds the next stop.
  var held: HelpLimit?
  var offer: (() -> AnyView)?
  var onLeave: (() -> Void)?

  @State private var came: (from: StudyNext, next: StudyNext)?
  @State private var starting = VisitRequest<Bool>()
  /// The stop the start on its way is for: a call, or the practice it offers in its place.
  @State private var startingKey: String?
  @State private var moving = VisitRequest<Bool>()
  @State private var undoSkip = VisitRequest<Bool>()
  /// Taps that left a stop waiting here, so a retry the same run answers follows it again.
  @State private var waits = 0
  /// Times the learner came back to the app to a lesson that couldn't be written.
  @State private var returns = 0
  @State private var lessonRead: LessonRead?
  @State private var writingSteps: StopSteps?
  @State private var ended: EndedRun?
  @State private var lost: String?
  @State private var connections = 0
  @State private var waitedFor: String?
  @State private var isReviewIntroOpen = false
  @AccessibilityFocusState private var isStartFocused: Bool

  private var next: StudyNext {
    if let came, came.from == read { came.next } else { read }
  }

  private var stop: GoalStop? {
    let asked = next == read ? next.startableStop(stopKey) : nil
    return asked ?? next.next
  }

  var body: some View {
    Group {
      if let stop {
        let readiness = readiness(stop)
        let cap = lessonCap(stop, readiness: readiness)
        LimitClock(limit: cap) { now in
          let opened = cap?.isOpen(at: now) == true
          let shown: StopReadiness =
            if case .refused(.limitReached) = readiness, opened { .ready } else { readiness }
          content(stop, readiness: shown, limit: opened ? nil : cap)
        }
      } else {
        PageLoading()
          .onAppear { router.openStudy(.today) }
      }
    }
    // Its free lessons left say whether the next one is held, as the task before it just changed.
    .loads(today.today, refreshable: false)
    .onVisitEnd {
      starting.leave()
      moving.leave()
      undoSkip.leave()
    }
  }

  private func content(_ stop: GoalStop, readiness: StopReadiness, limit: HelpLimit?) -> some View {
    let isWriting = readiness == .writing

    // The session never opens the lesson on its own: moving on only takes the card away. It says
    // the lesson is ready itself.
    return WaitHold(isReady: !isWriting, announcement: nil) { stage in
      screen(stop, readiness: readiness, stage: stage, limit: limit)
    } onMoveOn: {
      if isWrittenWhileWaiting(stop) {
        isStartFocused = true
      }
    }
    .taskThroughPush(
      id: FollowedStop(
        key: stop.key, writing: writing(stop), waits: waits, returns: returns,
        connections: connections)
    ) {
      await follow(stop)
    }
    .onChange(of: scenePhase) { _, phase in
      if phase == .active, readiness == .failed { returns += 1 }
    }
    .onChange(of: isWriting, initial: true) { _, writing in
      if writing { waitedFor = stop.key }
    }
    .onChange(of: isWrittenWhileWaiting(stop)) { _, written in
      if written, stop.kind == .lesson { announceWritten() }
    }
    .announcesStatus(refusedLine(stop, readiness: readiness))
    .studySkipOptions(
      stop.canSkip && !starting.isRunning && !moving.isRunning
        ? .next(StopPlace(stop, goalID: goalID), stop, skipped: skipped) : nil,
      showsOptions: false,
      label: Text("More options for \(stop.displayTitle)", tableName: "Today")
    ) {
      EmptyView()
    }
  }

  private func screen(
    _ stop: GoalStop, readiness: StopReadiness, stage: WaitStage, limit: HelpLimit?
  ) -> some View {
    let held: WaitHolding? =
      switch stage {
      case .waiting(let holding?) where isWrittenWhileWaiting(stop):
        WaitHolding {
          holding.moveOn()
          start(stop)
        }
      default: nil
      }
    return NextStopWait(
      dots: story?.dots,
      goalID: goalID, lessonID: stop.kind == .lesson ? stop.lessonId : nil,
      held: held,
      isWritten: lessonRead?.status == .ready,
      isWaiting: readiness == .writing || held != nil, note: note
    ) { isPane in
      if isPane {
        UpNextBlock(next: next, stopKey: stop.key)
      }
    } upNext: {
      words(stop, readiness: readiness, limit: limit)
    } actions: {
      actions(stop, readiness: readiness, isHeld: held != nil, limit: limit)
        .disabled(moving.isRunning)
    }
  }

  /// A practice goes by what it's on, which its mark can't say; any other stop by its own name.
  private func shownTitle(_ stop: GoalStop) -> String? {
    stop.kind == .practice ? next.block.title : nil
  }

  @ViewBuilder
  private func words(_ stop: GoalStop, readiness: StopReadiness, limit: HelpLimit?) -> some View {
    if let limit, limit.needsAccount {
      // Main's: what waits is the lesson itself, a free account away, so its minutes and title stay.
      Section {
        UpNextWords(stop: stop, title: shownTitle(stop), line: Self.keepGoing, isReady: false)
          .stageStartRoom()
      }
    } else if let limit {
      // Main's `LockedWords`: the cap's words take the title's place, and what stays free is a row
      // that opens it. Kind and minutes come back only once the lesson opens again.
      Section {
        let words = limit.words(.lessons)
        UpNextWords(
          stop: stop, title: shownTitle(stop),
          held: words.title.map {
            (String(localized: $0), words.line.map { String(localized: $0) })
          }
        )
        .stageStartRoom()
      }

      if let alternative = alternative(to: stop) {
        Section {
          Button {
            start(alternative)
          } label: {
            StopRow(stop: alternative, isBusy: starting.isRunning)
          }
          .tint(.primary)
          .disabled(starting.isRunning)
        }
      }
    } else {
      Section {
        UpNextWords(
          stop: stop, title: shownTitle(stop),
          line: readiness == .failed ? failedLine(stop) : nil,
          isReady: readiness == .ready, failed: readiness == .failed,
          writing: readiness == .writing && stop.kind != .mock && lost != stop.key
            ? (steps(stop), writingTitle(stop)) : nil
        )
        .stageStartRoom()

        if stop.kind == .mock, readiness == .writing {
          MockPreparingNote(
            title: MockPreparing.title, goalID: goalID, surface: "nextStop",
            read: { [exam, goalID] in await exam.mockWriting(goalId: goalID, planned: true) },
            written: {
              ended = EndedRun(key: stop.key, end: .written)
              return true
            },
            ended: { ended = EndedRun(key: stop.key, end: $0) }
          )
          .listRowSeparator(.hidden, edges: .top)
        } else if readiness == .writing, lost == stop.key {
          GenerationFailureNotice(failure: .connection) {
            lost = nil
            connections += 1
          }
          .listRowSeparator(.hidden, edges: .top)
        } else if readiness == .writing {
          WritingSteps(wait: steps(stop), name: writingTitle(stop))
            .listRowSeparator(.hidden, edges: .top)
        }

        if let paper = stop.paper, paper.canDefer {
          BusyButton(isBusy: moving.isRunning) {
            move(stop, day: paper.day)
          } label: {
            if next.isDated(stop) {
              Text(
                LocalizedStringResource(
                  "putOffMock", defaultValue: "Later", table: "Session",
                  comment:
                    "[button] Moves a mock exam the learner asked for on a day to their next day."))
            } else {
              Text(
                "Do the next lessons first", tableName: "Session",
                comment: "Moves this mock exam so the learner can do the next lessons first.")
            }
          }
          .buttonStyle(.outline)
          .disabled(starting.isRunning)
          // It sits under the stop's centered words, so it centers with them, as on web and Android.
          .frame(maxWidth: .infinity)
          .listRowSeparator(.hidden)
          if moving.outcome == true {
            FailureLine(
              message: LocalizedStringResource(
                "That didn’t save. Try again.", table: "Today",
                comment: "A change couldn't be saved"))
          }
        }

        // An instrument's Review is a set to play, which has no questions to explain.
        if stop.kind == .review, stop.questions != nil {
          ReviewIntro(isOpen: $isReviewIntroOpen)
        }
      }
    }

    if let offer {
      Section {
        offer()
      }
    }

    if limit == nil {
      problem(stop, readiness: readiness)
    }
  }

  @ViewBuilder
  private func problem(_ stop: GoalStop, readiness: StopReadiness) -> some View {
    switch readiness {
    case .refused(let refusal):
      Section {
        LessonUnavailableView(refusal: refusal, isNotice: true) {
          start(stop)
        }
      }
    case .setAside:
      Section {
        StateMessage {
          Label {
            Text(Self.setAsideTitle)
          } icon: {
            Image(systemName: "exclamationmark.circle")
          }
        } description: {
          Text(Self.setAsideReason)
        }
      }
    case .failed, .ready, .writing:
      EmptyView()
    }
  }

  private func steps(_ stop: GoalStop) -> GenerationWait {
    let kind = writingKind(stop)

    if let shown = writingSteps, shown.key == stop.key, shown.wait.kind == kind {
      return shown.wait
    }

    return GenerationWait(kind: kind).started
  }

  private func writingKind(_ stop: GoalStop) -> GenerationWait.Kind {
    guard stop.kind != .lesson, case .writing(let content, _) = writing(stop) else {
      return .lesson
    }

    return switch content {
    case .questions: .challengeQuestions
    case .essay: .writingPrompt
    case .lesson, .mock: .lesson
    }
  }

  /// What's being written: a practice and a test wait for questions as a fight does, each under its
  /// own name.
  private func writingTitle(_ stop: GoalStop) -> LocalizedStringResource {
    let kind = writingKind(stop)
    return kind == .challengeQuestions ? stop.kind.writingName : kind.name
  }

  /// A run that takes over from one that stopped starts the steps over.
  private func record(_ event: GenerationEvent, of run: String, for stop: GoalStop) {
    let kind = writingKind(stop)
    var shown =
      writingSteps.flatMap {
        $0.key == stop.key && $0.run == run && $0.wait.kind == kind ? $0 : nil
      }
      ?? StopSteps(key: stop.key, run: run, wait: GenerationWait(kind: kind).started)
    shown.wait.apply(event)
    writingSteps = shown
  }

  private func refusedLine(_ stop: GoalStop, readiness: StopReadiness) -> String? {
    switch readiness {
    case .refused(let refusal): LessonUnavailableView(refusal: refusal) {}.said
    case .setAside: [Self.setAsideTitle, Self.setAsideReason].joinedSentences()
    case .failed: failedLine(stop)
    case .ready, .writing: nil
    }
  }

  private static let lessonReady = String(
    localized: "Your lesson is ready.", table: "Session",
    comment: "A lesson written while the learner waited, offered with Start")

  private static let keepGoing = String(
    localized: "Keep going with a free account. Everything you learned comes with you.",
    table: "Session",
    comment:
      "On a guest's next lesson once their lessons without an account are used, over Create a free account"
  )

  private static let unfinished = String(
    localized: "We couldn’t get this lesson ready", table: "Session",
    comment: "A lesson whose writing failed, offered again with Try again")

  private static let unfinishedStop = String(
    localized: "We couldn’t get this ready", table: "Session",
    comment:
      "A practice, a test or a fight whose questions couldn't be written, offered again with Try again"
  )

  private func failedLine(_ stop: GoalStop) -> String {
    stop.kind == .lesson ? Self.unfinished : Self.unfinishedStop
  }

  private static let setAsideTitle = String(
    localized: "This lesson isn’t available", table: "Session",
    comment: "A lesson its quality checks set aside")

  private static let setAsideReason = String(
    localized: "Your plan goes on without it.",
    table: "Session", comment: "A lesson its quality checks set aside")

  @ViewBuilder
  private func actions(_ stop: GoalStop, readiness: StopReadiness, isHeld: Bool, limit: HelpLimit?)
    -> some View
  {
    if limit == nil, readiness == .ready || readiness == .failed, !isHeld {
      UpNextActions(
        stop: stop, back: story?.back, isBusy: isStarting(stop), failed: readiness == .failed,
        instead: stop.practiceInstead.map { practice in
          (isStarting(practice), { start(practice) })
        }
      ) {
        start(stop)
      }
      .accessibilityFocused($isStartFocused)
    } else {
      if let back = story?.back {
        StepBackButton(
          label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
          action: back)
      }

      if let limit {
        LimitLogIn(limit: limit)

        LimitWayOn(limit: limit)
          .buttonStyle(.mainAction)
      } else if let alternative = alternative(to: stop), !isHeld {
        BusyButton(isBusy: starting.isRunning) {
          start(alternative)
        } label: {
          Text("Review now", tableName: "Session", comment: "Starts the day's review instead")
        }
        .buttonStyle(.mainAction)
      } else if readiness == .writing, !isHeld {
        UpNextActions(stop: stop, isWaiting: true) {}
      } else if readiness == .setAside {
        Button {
          onLeave?()
          router.openStudy(.today)
        } label: {
          Text("Continue", tableName: "Session", comment: "Opens the session's next block")
        }
        .buttonStyle(.mainAction)
      }
    }
  }

  private var note: BarNote? {
    if starting.outcome == true {
      return BarNote(
        LocalizedStringResource(
          "We couldn’t open the next step. Try again.", table: "Session",
          comment: "Opening the next step failed"))
    }

    // Back on the path, the lesson comes next again.
    return SkipUndo.note(today: today, plans: plans, undo: undoSkip) {
      await today.today.refresh()
      if let next = today.view?.next { draw(next) }
    }
  }

  private func readiness(_ stop: GoalStop) -> StopReadiness {
    StopReadiness(
      stop: stop, read: lessonRead, writing: writing(stop),
      runEnd: ended.flatMap { $0.key == stop.key ? $0.end : nil })
  }

  private func writing(_ stop: GoalStop) -> StopWriting? {
    today.writing(StopPlace(goalID: goalID, stopKey: stop.key))
      ?? (stop.paper?.requested == true ? .writing(.mock, run: nil) : nil)
  }

  /// A cap holding the lesson until it opens again: the one its start was refused with, or the free
  /// lessons used up before any tap.
  private func lessonCap(_ stop: GoalStop, readiness: StopReadiness) -> HelpLimit? {
    let refused: HelpLimit? =
      if case .refused(let refusal) = readiness, case .limitReached = refusal {
        refusal.limit
      } else {
        nil
      }

    let told = next == read && stop.key == read.nextKey ? held : nil

    return refused ?? told ?? stop.hold?.helpLimit
  }

  private func alternative(to stop: GoalStop) -> GoalStop? {
    next.review.map(\.stop).flatMap { $0.key != stop.key && $0.canStart ? $0 : nil }
  }

  /// Offered, never opened on its own: the learner may be reading, or doing what "While you wait"
  /// offered.
  private func isWrittenWhileWaiting(_ stop: GoalStop) -> Bool {
    waitedFor == stop.key && readiness(stop) == .ready
  }

  private func isStarting(_ stop: GoalStop) -> Bool {
    starting.isRunning && startingKey == stop.key
  }

  private func move(_ stop: GoalStop, day: Int?) {
    guard !starting.isRunning, !moving.isRunning else { return }
    starting.outcome = nil
    let request = StopPlace(stop, goalID: goalID)
    moving.run {
      switch await today.deferMock(request, day: day) {
      case .done(let next):
        guard !Task.isCancelled else { return nil }
        draw(next)
        return false
      case .failed: return true
      case .obsolete: return nil
      }
    }
  }

  private func start(_ stop: GoalStop) {
    guard !starting.isRunning, !moving.isRunning else { return }
    moving.outcome = nil

    let request = StopPlace(stop, goalID: goalID)
    let shown = self.stop?.key
    let afterWriting = ended?.key == stop.key
    startingKey = stop.key

    starting.run {
      switch await today.start(request, afterWriting: afterWriting) {
      case .done(let destination):
        guard !Task.isCancelled else { return nil }
        follow(destination, shown: shown)
        return false
      case .failed:
        return true
      case .obsolete:
        return nil
      }
    }
  }

  private func follow(_ destination: StudyDestination, shown: String?) {
    switch destination {
    case .upNext(let place) where place.stopKey == shown:
      lessonRead = nil
      ended = nil
      lost = nil
      waits += 1
    case .changed(let next):
      draw(next)
    default:
      onLeave?()
      router.openStudy(destination)
    }
  }

  private func skipped(_ skip: StopSkip) {
    if let story = skip.story {
      onLeave?()
      router.tell(story, goalID: goalID, next: skip.next)
    } else {
      draw(skip.next)
    }
  }

  private func draw(_ answer: GoalNext?) {
    if let next = answer?.open {
      came = (from: read, next: next)
    } else {
      onLeave?()
      router.openStudy(.today)
    }
  }

  /// VoiceOver says it however busy it is. It lands on Start once the wait moves on, so a learner
  /// still on the card can't open the lesson with a tap meant for an answer.
  private func announceWritten() {
    var announcement = AttributedString(Self.lessonReady)
    announcement.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(announcement).post()
  }

  private func follow(_ stop: GoalStop) async {
    if stop.kind == .lesson, let lessonID = stop.lessonId {
      await followLesson(stop, lessonID: lessonID)
    } else if case .writing(let content, let run) = writing(stop), content != .mock {
      guard let run else {
        ended = EndedRun(key: stop.key, end: .written)
        return
      }

      let end = await store.followStopRun(run) { run, event in record(event, of: run, for: stop) }

      guard !Task.isCancelled else { return }

      if let end {
        ended = EndedRun(key: stop.key, end: end)
      } else {
        lost = stop.key
      }
    }
  }

  /// Only while something says the lesson isn't written, until an answer names no run writing it.
  /// Nothing but a tap changes that answer, so one that failed is read again only as the learner
  /// comes back to the app, when another device may have tried again.
  private func followLesson(_ stop: GoalStop, lessonID: String) async {
    guard readiness(stop) == .writing || readiness(stop) == .failed else { return }

    while true {
      if let readiness = await store.lessonReadiness(lessonID: lessonID), !Task.isCancelled {
        show(readiness, of: lessonID)

        if readiness.status == .generating,
          let followed = await store.followWriting(
            lessonID: lessonID, run: readiness.generationId,
            progress: { run, event in record(event, of: run, for: stop) }),
          !Task.isCancelled
        {
          show(followed, of: lessonID)
        }
      }

      switch readiness(stop) {
      case .writing: break
      case .failed: return
      case .ready, .refused, .setAside:
        store.lessonChanged()
        return
      }

      do {
        try await Task.sleep(for: .seconds(5))
      } catch {
        return
      }
    }
  }

  private func show(_ readiness: Components.Schemas.LessonReadiness, of lessonID: String) {
    if let status = LessonStatus(rawValue: readiness.status.rawValue) {
      lessonRead = LessonRead(lessonID: lessonID, status: status, setAside: readiness.setAside)
    }
  }
}

/// Beside Up next where there's room: the block by its name and its stops, the one shown highlighted.
/// A stop from outside the block, such as a dated mock or the stage's mistakes, is listed alone,
/// with no block's name over it.
private struct UpNextBlock: View {
  let next: StudyNext
  let stopKey: String

  var body: some View {
    let inBlock = next.blockStops.contains { $0.key == stopKey }
    let outside = inBlock ? nil : next.stops.first { $0.key == stopKey }

    Section {
      ForEach(outside.map { [$0] } ?? next.blockStops) { stop in
        if stop.key == stopKey {
          StopRow(stop: stop)
            .currentRow(keepsSeparators: true, fill: .surface3)
        } else {
          StopRow(stop: stop)
        }
      }
    } header: {
      if outside == nil, let title = next.block.title {
        SectionTitle(Text(verbatim: title))
      }
    }
  }
}

private struct FollowedStop: Equatable {
  let key: String
  let writing: StopWriting?
  let waits: Int
  let returns: Int
  let connections: Int
}

private struct EndedRun {
  let key: String
  let end: StopRunEnd
}

private struct StopSteps {
  let key: String
  let run: String
  var wait: GenerationWait
}

/// Main's next stop while its lesson is written: what's next, and, only while the goal's lesson 1 is
/// written, "Play a lesson now" in the bar.
private struct NextStopWait<SoFar: View, UpNext: View, Actions: View>: View {
  let dots: StepDots?
  let goalID: String?
  let lessonID: String?
  let held: WaitHolding?
  let isWritten: Bool
  let isWaiting: Bool
  let note: BarNote?
  @ViewBuilder let soFar: (_ isPane: Bool) -> SoFar
  @ViewBuilder let upNext: () -> UpNext
  @ViewBuilder let actions: () -> Actions

  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    // One column as main's and as in portrait; a foldable's hinge still gives each part a page.
    PaneSplit(atHingeOnly: true) {
      ZoonkList {
        soFar(true)
      }
    } secondary: {
      ZoonkList {
        upNext()
      }
      .bottomBar(note: note) { bar }
    } single: {
      ZoonkList {
        soFar(false)
        upNext()
      }
      .bottomBar(note: note) { bar }
    }
    .taskProgressBar(dots)
    .loads(firstLessonSetup.map { [$0] } ?? [], refreshable: false)
    .measuresWait(surface: "nextStop", contentKind: "lesson", isActive: isWaiting, goalID: goalID)
  }

  /// Only the goal's lesson 1 offers the ready lessons while it's written, never a later one.
  private var firstLessonSetup: Resource<GoalOnboarding>? {
    guard isWaiting, !isWritten, let goalID, lessonID != nil else {
      return nil
    }

    return onboarding.onboarding(goalID: goalID)
  }

  private var offersLessons: Bool {
    guard let lessonID else { return false }
    return firstLessonSetup?.value?.firstLesson?.value1.id == lessonID
  }

  @ViewBuilder private var bar: some View {
    if let held {
      Button(action: held.moveOn) {
        Text(LessonWaitWords.start)
      }
      .buttonStyle(.mainAction)
      .buttonSizing(.flexible)
      .keyboardShortcut(.defaultAction)
    } else {
      actions()

      if let goalID, offersLessons {
        PlayLessonNowButton(goalID: goalID)
      }
    }
  }
}

extension GoalStop.Kind {
  /// A stop that isn't a lesson, while its questions are written: each under its own name.
  fileprivate var writingName: LocalizedStringResource {
    switch self {
    case .practice:
      LocalizedStringResource(
        "Writing your practice", table: "Session",
        comment: "Up next, while a practice's questions are being written")
    case .test:
      LocalizedStringResource(
        "Writing your test", table: "Session",
        comment: "Up next, while a test's questions are being written")
    default:
      LocalizedStringResource(
        "Getting the Trickster ready", table: "Session",
        comment: "Up next, while the questions of a fight with the Trickster are being written")
    }
  }
}
