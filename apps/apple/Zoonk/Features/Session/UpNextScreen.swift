import SwiftUI

struct UpNextScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(ExamStore.self) private var exam
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  let goalID: String
  let read: NextSet
  var stopKey: String?
  var story: StoryEnd?
  /// The cap the task's completion said holds the next stop.
  var held: HelpLimit?
  var offer: (() -> AnyView)?
  var onLeave: (() -> Void)?

  @State private var came: (from: NextSet, next: NextSet)?
  @State private var starting = VisitRequest<Bool>()
  @State private var moving = VisitRequest<Bool>()
  /// Taps that left a stop waiting here, so a retry the same run answers follows it again.
  @State private var waits = 0
  @State private var lessonRead: LessonRead?
  @State private var lessonKind = GenerationWait.Kind.lesson
  @State private var writingSteps: StopSteps?
  @State private var ended: String?
  @State private var waitedFor: String?
  @State private var isReviewIntroOpen = false
  @AccessibilityFocusState private var isStartFocused: Bool

  private var next: NextSet {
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
    .taskThroughPush(id: FollowedStop(key: stop.key, writing: writing(stop), waits: waits)) {
      await follow(stop)
    }
    .onChange(of: isWriting, initial: true) { _, writing in
      if writing { waitedFor = stop.key }
    }
    .onChange(of: isWrittenWhileWaiting(stop)) { _, written in
      if written, stop.kind == .lesson { announceWritten() }
    }
    .announcesStatus(refusedLine(readiness))
    .studySkipOptions(
      stop.canSkip && !starting.isRunning && !moving.isRunning
        ? .next(StopRequest(stop, in: next, goalID: goalID), stop, skipped: skipped) : nil,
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
      kind: lessonKind, goalID: goalID, lessonID: stop.kind == .lesson ? stop.lessonId : nil,
      held: held,
      isWritten: lessonRead?.status == .ready,
      isWaiting: readiness == .writing || held != nil, note: note
    ) { _ in
      Section {
        // An account is a way on, not a lock: the lesson keeps its own mark while it waits for one.
        UpNextLine(
          next: next, stopKey: stop.key,
          state: limit.map { $0.needsAccount ? .ready : .locked } ?? lineState(readiness),
          arrives: story?.arrives ?? false
        )
        .stageStartRoom()
        .rowInsets(.bottom, 0)
      }
      // As on main's stage, the title stands 24pt under the line's room: half the list's gap and
      // the title row's own inset.
      .sectionSpacing(0)
    } upNext: {
      words(stop, readiness: readiness, limit: limit)
    } actions: {
      actions(stop, readiness: readiness, isHeld: held != nil, limit: limit)
        .disabled(moving.isRunning)
    }
  }

  private func lineState(_ readiness: StopReadiness) -> StopsLine.NextState {
    switch readiness {
    case .refused: .locked
    case .failed, .setAside: .failed
    case .writing: .waiting
    case .ready: starting.outcome == true ? .failed : .ready
    }
  }

  @ViewBuilder
  private func words(_ stop: GoalStop, readiness: StopReadiness, limit: HelpLimit?) -> some View {
    if let limit, limit.needsAccount {
      // Main's: what waits is the lesson itself, a free account away, so its minutes and title stay.
      Section {
        UpNextWords(stop: stop, line: Self.keepGoing, isReady: false)
      }
    } else if let limit {
      // Main's `LockedWords`: the cap's words take the title's place, and what stays free is a row
      // that opens it. Kind and minutes come back only once the lesson opens again.
      Section {
        let words = limit.words(.lessons)
        UpNextWords(
          stop: stop,
          held: words.title.map {
            (String(localized: $0), words.line.map { String(localized: $0) })
          })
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
          stop: stop, line: readiness == .failed ? Self.unfinished : reviewLine(stop),
          isReady: readiness == .ready)

        if stop.kind == .mock, readiness == .writing {
          MockPreparingNote(
            title: MockPreparing.title, goalID: goalID, surface: "nextStop",
            read: { [exam, goalID] in await exam.mockWriting(goalId: goalID, planned: true) },
            written: {
              ended = stop.key
              return true
            },
            stopped: { ended = stop.key })
        } else if readiness == .writing {
          WritingSteps(wait: steps(stop)).listRowSeparator(.hidden, edges: .top)
        }

        if let paper = stop.paper, paper.canDefer {
          BusyButton(isBusy: moving.isRunning) {
            move(stop, day: paper.day)
          } label: {
            Text(
              LocalizedStringResource(
                "putOffMock", defaultValue: "Later", table: "Session",
                comment:
                  "[button] Puts off the mock exam that comes next: it comes back later in the learner's plan."
              ))
          }
          .buttonStyle(.outline)
          .disabled(starting.isRunning)
          if moving.outcome == true {
            FailureLine(
              message: LocalizedStringResource(
                "That didn’t save. Try again.", table: "Today",
                comment: "A change couldn't be saved"))
          }
        }

        if stop.kind == .review {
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

  private func reviewLine(_ stop: GoalStop) -> String? {
    stop.kind == .review && ReviewIntro.isEarly(goalID: goalID) ? ReviewIntro.earlyLine : nil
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
      return lessonKind
    }

    return switch content {
    case .questions: .challengeQuestions
    case .essay: .writingPrompt
    case .lesson, .mock: lessonKind
    }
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

  private func refusedLine(_ readiness: StopReadiness) -> String? {
    switch readiness {
    case .refused(let refusal): LessonUnavailableView(refusal: refusal) {}.said
    case .setAside: [Self.setAsideTitle, Self.setAsideReason].joinedSentences()
    case .failed: Self.unfinished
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
        stop: stop, back: story?.back, isBusy: starting.isRunning, failed: readiness == .failed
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
        LimitWayOn(limit: limit)
          .buttonStyle(.mainAction)
      } else if let alternative = alternative(to: stop), !isHeld {
        BusyButton(isBusy: starting.isRunning) {
          start(alternative)
        } label: {
          Text("Review now", tableName: "Session", comment: "Starts the day's review instead")
        }
        .buttonStyle(.mainAction)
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

    return nil
  }

  private func readiness(_ stop: GoalStop) -> StopReadiness {
    StopReadiness(
      stop: stop, read: lessonRead, writing: writing(stop), runEnded: ended == stop.key)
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

  private func move(_ stop: GoalStop, day: Int?) {
    guard !starting.isRunning, !moving.isRunning else { return }
    starting.outcome = nil
    let request = StopRequest(stop, in: next, goalID: goalID)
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

    if stop.kind == .review {
      ReviewIntro.noteStart(goalID: goalID)
    }

    let request = StopRequest(stop, in: next, goalID: goalID)
    let shown = self.stop?.key
    let afterWriting = ended == stop.key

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
      if let run {
        await store.followStopRun(run) { run, event in record(event, of: run, for: stop) }
      }

      if !Task.isCancelled {
        ended = stop.key
      }
    }
  }

  /// Only while something says the lesson isn't written, until it is. One its checks set aside is
  /// never written, so it isn't read again.
  private func followLesson(_ stop: GoalStop, lessonID: String) async {
    while readiness(stop) == .writing || readiness(stop) == .failed {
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

      guard readiness(stop) == .writing || readiness(stop) == .failed else {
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
    lessonKind = GenerationWait.Kind(readiness)

    if let status = LessonStatus(rawValue: readiness.status.rawValue) {
      lessonRead = LessonRead(lessonID: lessonID, status: status, setAside: readiness.setAside)
    }
  }
}

private struct StopSteps {
  let key: String
  let run: String
  var wait: GenerationWait
}

private struct FollowedStop: Equatable {
  let key: String
  let writing: StopWriting?
  let waits: Int
}

/// Main's next stop while its lesson is written: what's next, and, only while the goal's lesson 1 is
/// written, the lessons to try under it.
private struct NextStopWait<SoFar: View, UpNext: View, Actions: View>: View {
  let dots: StepDots?
  let kind: GenerationWait.Kind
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
  @Environment(SampleLessonsStore.self) private var sampleLessons

  var body: some View {
    PaneSplit {
      ZoonkList {
        soFar(true)
      }
    } secondary: {
      ZoonkList {
        upNext()
        lessons
      }
      .bottomBar(note: note) { bar }
    } single: {
      ZoonkList {
        soFar(false)
        upNext()
        lessons
      }
      .bottomBar(note: note) { bar }
    }
    // As on main, the bar holds a story's dots and nothing else: the line of stops is the set.
    .taskProgressBar(dots)
    .loads(tryLessonsReads, refreshable: false)
    .measuresWait(surface: "nextStop", contentKind: "lesson", isActive: isWaiting, goalID: goalID)
  }

  @ViewBuilder private var lessons: some View {
    if let goalID, offersLessons {
      SampleLessonsSection(tried: .wait(goalId: goalID))
    }
  }

  /// Main's `listFirstLessonSampleLessons`: only the goal's lesson 1 offers lessons to try while
  /// it's written, never a later one.
  private var firstLessonSetup: Resource<GoalOnboarding>? {
    guard isWaiting, !isWritten, let goalID, lessonID != nil else {
      return nil
    }

    return onboarding.onboarding(goalID: goalID)
  }

  private var offersLessons: Bool {
    firstLessonSetup?.value?.firstLesson?.value1.id == lessonID
  }

  private var tryLessonsReads: [any CachedResource] {
    guard let setup = firstLessonSetup else {
      return []
    }

    return offersLessons ? [setup, sampleLessons.lessons(goalID: goalID)] : [setup]
  }

  @ViewBuilder private var bar: some View {
    if let held {
      Button(action: held.moveOn) {
        Text(LessonWaitWords(kind).start)
      }
      .buttonStyle(.mainAction)
      .buttonSizing(.flexible)
      .keyboardShortcut(.defaultAction)
    } else {
      actions()
    }
  }
}
