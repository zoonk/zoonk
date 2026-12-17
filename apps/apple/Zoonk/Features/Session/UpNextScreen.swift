import SwiftUI

struct UpNextScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(ExamStore.self) private var exam
  @Environment(PlanStore.self) private var plans
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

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
  @State private var lessonRead: LessonRead?
  @State private var lessonKind = GenerationWait.Kind.lesson
  @State private var ended: String?
  @State private var waitedFor: String?
  @State private var warmUp: FirstLessonWarmUp?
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
    return WaitHold(surface: .lessonWait, isReady: !isWriting, announcement: nil) { stage in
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
    let deckID: String? =
      switch stage {
      case .waiting: warmUpDeckID(stop, readiness: readiness)
      case .ready: nil
      }

    return NextStopWait(
      dots: story?.dots, next: next,
      kind: lessonKind, deckID: deckID, goalID: goalID, held: held,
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
    if let limit {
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
          line: readiness == .failed ? failedLine(stop) : reviewLine(stop),
          isReady: readiness == .ready, failed: readiness == .failed
        )
        .stageStartRoom()

        if stop.kind == .mock, readiness == .writing {
          MockPreparingNote(
            title: MockPreparing.title, goalID: goalID, surface: "nextStop",
            read: { [exam, goalID] in await exam.mockWriting(goalId: goalID, planned: true) },
            written: {
              ended = stop.key
              return true
            },
            stopped: { ended = stop.key })
        } else if let line = waitLine(stop, readiness: readiness) {
          line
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

  private func waitLine(_ stop: GoalStop, readiness: StopReadiness) -> AnyView? {
    if isWrittenWhileWaiting(stop) {
      return stop.kind == .lesson ? AnyView(Text(Self.lessonReady)) : nil
    }

    guard readiness == .writing, stop.kind != .mock else {
      return nil
    }

    return AnyView(
      Label {
        if stop.kind == .lesson {
          Text(lessonKind.writingNote)
        } else {
          Text(stop.kind.writingName)
        }
      } icon: {
        ProgressView()
      }
      .foregroundStyle(.mutedForeground)
      .frame(maxWidth: .infinity))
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

  /// Only for the lesson being written, never one that failed or can't be written.
  private func warmUpDeckID(_ stop: GoalStop, readiness: StopReadiness) -> String? {
    guard let warmUp, warmUp.lessonID == stop.lessonId, readiness == .writing || readiness == .ready
    else {
      return nil
    }

    return warmUp.deckID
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

    if stop.kind == .review {
      ReviewIntro.noteStart(goalID: goalID)
    }

    let request = StopPlace(stop, goalID: goalID)
    let shown = self.stop?.key
    let afterWriting = ended == stop.key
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
        await store.followStopRun(run)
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
            lessonID: lessonID, run: readiness.generationId),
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

    // Read only while the lesson isn't written, so it's kept for a learner still guessing.
    if let deckID = readiness.warmUpId {
      warmUp = FirstLessonWarmUp(lessonID: lessonID, deckID: deckID)
    }

    if let status = LessonStatus(rawValue: readiness.status.rawValue) {
      lessonRead = LessonRead(lessonID: lessonID, status: status, setAside: readiness.setAside)
    }
  }
}

/// Beside Up next where there's room: the block by its name and its stops, the one shown highlighted.
/// A dated mock isn't part of the block, so it's listed alone, with no block's name over it.
private struct UpNextBlock: View {
  let next: StudyNext
  let stopKey: String

  var body: some View {
    let dated = next.datedMock.flatMap { $0.key == stopKey ? $0 : nil }

    Section {
      ForEach(dated.map { [$0] } ?? next.blockStops) { stop in
        if stop.key == stopKey {
          StopRow(stop: stop)
            .currentRow(keepsSeparators: true, fill: .surface3)
        } else {
          StopRow(stop: stop)
        }
      }
    } header: {
      if dated == nil, let title = next.block.title {
        SectionTitle(Text(verbatim: title))
      }
    }
  }
}

private struct FollowedStop: Equatable {
  let key: String
  let writing: StopWriting?
  let waits: Int
}

private struct FirstLessonWarmUp {
  let lessonID: String
  let deckID: String
}

private struct NextStopWait<SoFar: View, UpNext: View, Actions: View>: View {
  let dots: StepDots?
  let next: StudyNext
  let kind: GenerationWait.Kind
  let deckID: String?
  let goalID: String?
  let held: WaitHolding?
  let isWritten: Bool
  let isWaiting: Bool
  let note: BarNote?
  @ViewBuilder let soFar: (_ isPane: Bool) -> SoFar
  @ViewBuilder let upNext: () -> UpNext
  @ViewBuilder let actions: () -> Actions

  @Environment(WaitVisit.self) private var visit
  @Environment(WarmUpStore.self) private var warmUps
  @State private var since = Date.now

  var body: some View {
    let deal = WaitDeal(deck: WaitDeck(id: deckID), visit: visit, warmUps: warmUps)
    let ready = held.map { held in
      WaitReady(label: Text(words.start), action: held.moveOn)
    }

    // One column as main's and as in portrait; a foldable's hinge still gives each part a page.
    PaneSplit(atHingeOnly: true) {
      ZoonkList {
        soFar(true)
      }
    } secondary: {
      ZoonkList {
        upNext()
        wait(deal)
      }
      .waitBar(bar(.page, deal, ready: ready))
      .bottomBar(note: note) { actions() }
    } single: {
      ZoonkList {
        soFar(false)
        upNext()
        wait(deal)
      }
      .waitBar(bar(.page, deal, ready: ready))
      .bottomBar(note: note) { actions() }
    }
    .taskProgressBar(dots)
    .waitProgress(deal, title: title, progress: { progress }, bar: bar(.pushed, deal, ready: ready))
    .measuresWait(surface: "nextStop", contentKind: "lesson", isActive: isWaiting, goalID: goalID)
  }

  @ViewBuilder
  private func wait(_ deal: WaitDeal) -> some View {
    if deckID != nil {
      WaitSections(deal: deal, goalID: goalID) {
        WaitStatusStrip(label: title, isDone: isWritten, share: share(at:))
      } progress: {
        EmptyView()
      }
    }
  }

  @ViewBuilder
  private var progress: some View {
    WaitHeading(
      title: title,
      description: isWritten ? nil : Text(kind.writingNote))

    upNext()
  }

  private var words: LessonWaitWords { LessonWaitWords(kind) }

  private var title: Text {
    isWritten ? Text(words.ready) : Text(kind.name)
  }

  /// The session doesn't hear the writing's steps, so the ring drifts over the run's usual time.
  private func share(at date: Date) -> Double {
    let elapsed = max(0, date.timeIntervalSince(since))
    return 0.95 * (1 - exp(-elapsed / (GenerationWait.usualSeconds(kind) / 2)))
  }

  private func bar(_ place: WaitBarPlace, _ deal: WaitDeal, ready: WaitReady?) -> WaitBar<
    EmptyView
  > {
    WaitBar(
      place: place, page: deal.page(visit), dealt: deal.dealt, ready: ready, library: nil,
      extra: { EmptyView() })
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
        "Writing your challenge", table: "Session",
        comment: "Up next, while a challenge's questions are being written")
    }
  }
}

extension GenerationWait.Kind {
  /// The next stop's line while its lesson is written: nothing else on it names a challenge.
  fileprivate var writingNote: LocalizedStringResource {
    switch self {
    case .challenge:
      LocalizedStringResource(
        "It starts here when it’s ready.", table: "Session",
        comment: "A challenge whose questions are being made")
    default:
      LocalizedStringResource(
        "Your lesson is usually ready in a few minutes.", table: "Session",
        comment: "A lesson being written")
    }
  }
}
