import SwiftUI

struct SessionScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  var summarySessionID: String?

  @State private var showsStoryBeat = false

  /// An exam goal's session questions can skip the Focus test's for today.
  private var examGoalID: String? {
    guard case .day(let view)? = today.today.value, view.goal.kind == .exam else {
      return nil
    }

    return view.goal.id
  }

  private var skipSource: StudySkipSource? {
    let playback = router.playback
    let sessionID = playback.readback?.sessionID ?? today.sessionID
    let isStopped = sessionID.map { playback.stoppedSessionID == $0 } ?? false
    guard summarySessionID == nil, !isStopped, !showsStoryBeat,
      playback.moment?.sessionCompleted != true
    else { return nil }

    let stored = sessionID.map { store.session(id: $0) }
    let held = today.freshDay
    let day: StudyDay? =
      switch stored?.state {
      case .loaded: stored?.freshValue
      case .idle, .loading, nil:
        playback.moment == nil
          ? held.flatMap { $0.session.id == sessionID ? $0.session : nil } : nil
      default: nil
      }
    guard let day, let goalID = day.goalId ?? held?.goal.id,
      let block = playback.nextBlock(in: day), block.skip == .offer,
      let request = StudySkipRequest(
        block, on: day, goalID: goalID, timeZone: TimeZone.current.identifier)
    else { return nil }

    return .next(request, sessionID: sessionID, label: studyBlockOptionsLabel(block))
  }

  var body: some View {
    let playback = router.playback

    ZStack {
      if summarySessionID == nil, let sessionID = today.sessionID,
        let blockID = playback.playingBlockID
      {
        QuestionBlockScreen(
          sessionId: sessionID, blockId: blockID,
          onFinished: { completion in
            let moment = try? StudyJSON.recode(completion, as: BlockMoment.self)
            playback.finish(moment)

            if let moment {
              store.apply(moment, sessionID: sessionID)
            }
          },
          onStop: {
            if case .failed = await store.stop(sessionID: sessionID, in: playback) {
              return false
            }

            return true
          },
          skipTestQuestions: examGoalID.map { goalID in
            SkipTestQuestionsAction(goalID: goalID) {
              let skipped = await plans.updateFocusTest(
                goalId: goalID, FocusTestControls(sessionQuestions: .skippedToday))

              if case .done = skipped { return true } else { return false }
            }
          },
          onGone: { playback.finish(nil) }
        )
        .id(blockID)
      } else {
        NavigationStack {
          Group {
            if let summarySessionID {
              SessionSummaryView(sessionID: summarySessionID, stopped: false, isExplicit: true)
                .loads(store.session(id: summarySessionID), refreshable: false)
            } else if let sessionID = playback.moment?.sessionId
              ?? playback.readback?.sessionID ?? playback.stoppedSessionID ?? today.sessionID
            {
              SessionContent(sessionID: sessionID)
            } else if let view = today.day, view.session.nextBlock != nil {
              // A day not opened yet shows its next step as Today read it; Start opens the day.
              NextStopView(
                day: view.session, sessionID: nil, goalID: view.session.goalId ?? view.goal.id,
                story: nil
              )
              // Covering Today, it holds Today's read itself, so a Start the day refused reads it again.
              .loads(today.today)
            } else {
              StateMessage {
                Label {
                  Text(
                    "No session open yet", tableName: "Session",
                    comment: "The session screen with no day opened")
                } icon: {
                  Image(systemName: "sun.max")
                }
              } description: {
                Text(
                  "Start today's session from Today.", tableName: "Session",
                  comment: "The session screen with no day opened")
              }
              .lonePage()
            }
          }
          .onPreferenceChange(StoryShowsBeat.self) { showsStoryBeat = $0 }
          .studySkipOptions(skipSource)
          .navigationTitle(
            Text("Today", tableName: "Session", comment: "Session's title: today's study")
          )
          .navigationBarTitleDisplayMode(.inline)
          .toolbar {
            ToolbarItem(placement: .cancellationAction) {
              Button(role: .close) {
                dismiss()
              }
            }
          }
        }
      }
    }
    .onDisappear {
      if summarySessionID == nil {
        playback.leave()
      }
    }
  }
}

private struct SessionContent: View {
  @Environment(AppRouter.self) private var router
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  let sessionID: String

  var body: some View {
    let session = store.session(id: sessionID)
    let playback = router.playback
    let stopped = playback.stoppedSessionID == sessionID

    Group {
      if !stopped, let moment = playback.moment, moment.sessionId == sessionID {
        // The block just finished: what it earned, one screen each, then Up next or the day's end.
        SessionStory(moment: moment, session: session, sessionID: sessionID)
          .id(moment.blockId)
      } else if let day = shownDay(session) {
        // One branch for Today's day and the session's own, so the read landing keeps this screen
        // and a Start already tapped on it.
        if stopped || day.nextBlock == nil {
          SessionSummaryView(sessionID: sessionID, stopped: stopped)
            .id(sessionID)
        } else if let readback = playback.readback {
          SessionStoryReadback(day: day, block: readback)
            .id(readback)
        } else {
          NextStopView(
            day: day, sessionID: sessionID, goalID: day.goalId ?? today.day?.goal.id, story: nil)
        }
      } else if SessionStoryEnding(session.state) == .failed {
        SessionLoadFailure(session: session)
      } else {
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .loads(session)
    // A block's screen closing over this one may have moved the day: read it again.
    .onChange(of: router.tasks.count) { previous, current in
      if current < previous, router.tasks.last == .session {
        Task { await session.refresh() }
      }
    }
  }

  /// Until the session's first read lands, the day as Today holds it, where the tap came from.
  private func shownDay(_ session: Resource<StudyDay>) -> StudyDay? {
    switch session.state {
    case .loaded(let day):
      return day
    case .idle, .loading:
      guard let held = today.day?.session, held.id == sessionID else {
        return nil
      }

      return held
    case .empty, .failed:
      return nil
    }
  }
}

private struct SessionStoryReadback: View {
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  let day: StudyDay
  let block: CompletedStudyBlock

  var body: some View {
    let resource = store.blockStory(block)

    Group {
      switch resource.state {
      case .loaded(let story) where !story.shownBeats.isEmpty:
        Story(
          beats: story.shownBeats, goalID: day.goalId, live: false,
          end: { end in AnyView(upNext(end)) })
      case .idle, .loading:
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
      case .loaded, .failed, .empty:
        upNext(nil)
      }
    }
    .loads(resource, refreshable: false)
  }

  private func upNext(_ story: StoryEnd?) -> some View {
    NextStopView(
      day: day, sessionID: block.sessionID, goalID: day.goalId ?? today.day?.goal.id, story: story)
  }
}

enum SessionStoryEnding: Equatable {
  case waiting
  case failed
  case dayEnd
  case upNext(StudyDay)

  init(_ state: LoadState<StudyDay>) {
    switch state {
    case .idle, .loading:
      self = .waiting
    case .empty, .failed:
      self = .failed
    case .loaded(let day):
      self = day.nextBlock == nil ? .dayEnd : .upNext(day)
    }
  }
}

private struct SessionLoadFailure: View {
  let session: Resource<StudyDay>
  var story: StoryEnd?

  var body: some View {
    if let back = story?.back {
      message(inBar: false)
        .taskProgressBar(story?.dots)
        .bottomBar {
          StepBackButton(
            label: Text(
              "Back", tableName: "Session", comment: "Goes to the story's previous screen"),
            action: back)
        }
    } else {
      message(inBar: true)
    }
  }

  private func message(inBar: Bool) -> some View {
    PageLoadFailure(inBar: inBar) {
      Label {
        Text("The session didn't load", tableName: "Session", comment: "Load failed")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } retry: {
      await session.refresh()
    }
  }
}

private struct SessionStory: View {
  @Environment(AppRouter.self) private var router
  @Environment(TodayStore.self) private var today

  let moment: BlockMoment
  let session: Resource<StudyDay>
  let sessionID: String

  @State private var opening = VisitRequest<Bool>()

  var body: some View {
    let continuation = SessionStoryContinuation(
      moment: moment, next: session.value.flatMap(router.playback.nextBlock(in:)))

    Story(
      beats: router.playback.lessonStory?.beats ?? moment.storyBeats,
      goalID: moment.goalId ?? moment.finishedChapter?.goalId,
      live: true, soundsOverride: router.playback.lessonStory?.soundsEnabled,
      end: continuation == .upNext ? { end in AnyView(upNext(end)) } : nil,
      lastDetail: continuation.lastTestOutChapter(for: moment).map { chapterID in
        {
          AnyView(
            TestOutLine {
              router.open(.testOut(chapterId: chapterID))
            })
        }
      },
      lastActions: continuation.task.map { next in { AnyView(openButton(next)) } },
      lastNote: opening.outcome == true
        ? BarNote(
          LocalizedStringResource(
            "We couldn't open the next step. Try again.", table: "Session",
            comment: "Opening the next step failed"))
        : nil,
      onDone: { router.playback.closeStory() }
    )
    .onDisappear {
      opening.leave()
    }
  }

  private func openButton(_ next: StudyBlock) -> some View {
    PracticeMainButton(
      title: LocalizedStringResource(
        "Continue", table: "Session", comment: "Moves to the story's next screen"),
      isBusy: opening.isRunning
    ) {
      opening.run {
        let result = await today.open(next, as: .block, sessionID: sessionID)
        guard !Task.isCancelled else { return nil }

        switch result {
        case .done(let destination):
          router.playback.closeStory()
          router.openStudy(destination)
          return false
        case .failed:
          return true
        case .obsolete:
          return nil
        }
      }
    }
  }

  private func upNext(_ end: StoryEnd) -> some View {
    SessionStoryUpNext(
      session: session, moment: moment, end: end,
      testOut: moment.testChapterID.map { ($0, moment.testOutOffer == nil) })
  }
}

struct SessionStoryUpNext: View {
  @Environment(TodayStore.self) private var today

  let session: Resource<StudyDay>
  let moment: BlockMoment
  let end: StoryEnd
  var testOut: (chapterID: String, isNextChapter: Bool)?
  var onLeave: (() -> Void)?

  var body: some View {
    switch SessionStoryEnding(session.state) {
    case .upNext(let day):
      NextStopView(
        day: day, sessionID: moment.sessionId, goalID: day.goalId ?? today.day?.goal.id,
        story: end, testOut: testOut, onLeave: onLeave)
    case .dayEnd:
      SessionSummaryView(sessionID: moment.sessionId, stopped: false)
        .id(moment.sessionId)
    case .failed:
      SessionLoadFailure(session: session, story: end)
    case .waiting:
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }
}

enum SessionStoryContinuation: Equatable {
  case dayEnd
  case upNext
  case ownStart(StudyBlock)

  init(moment: BlockMoment, next: StudyBlock?) {
    if moment.sessionCompleted {
      self = .dayEnd
    } else if let next, next.screen.hasOwnStartScreen {
      self = .ownStart(next)
    } else {
      self = .upNext
    }
  }

  var task: StudyBlock? {
    if case .ownStart(let block) = self { return block }
    return nil
  }

  func lastTestOutChapter(for moment: BlockMoment) -> String? {
    self == .upNext ? nil : moment.testOutOffer?.chapterId
  }

  static func hasUpNextAfterDuel(_ moment: BlockMoment) -> Bool {
    guard let next = moment.upNext, !next.screen.hasOwnStartScreen else { return false }
    if moment.held != nil || next.kind != .learn { return true }
    return next.lesson?.status != .generating && next.lesson?.status != .failed
  }
}

extension StudyBlock.Screen {
  var hasOwnStartScreen: Bool {
    switch self {
    case .challenge, .essay, .pattern: true
    case .lesson, .mistakesPractice, .session, .unknown: false
    }
  }
}

private struct NextStopView: View {
  @Environment(AppRouter.self) private var router
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  let day: StudyDay
  /// Nil while the day isn't opened.
  let sessionID: String?
  let goalID: String?
  /// The story this screen ends, for its dots and the way back to its earned screens.
  let story: StoryEnd?
  /// The chapter whose test the story's task offers, and whether it's the one the next stop
  /// starts.
  let testOut: (chapterID: String, isNextChapter: Bool)?
  let onLeave: (() -> Void)?

  @State private var action = VisitRequest<(failed: Bool, stopFailed: Bool)>()
  /// Taps that left a lesson waiting here, so a retry the same run answers follows it again.
  @State private var waits = 0
  @State private var isOpening = false
  @State private var isStopping = false
  private var failed: Bool { action.outcome?.failed ?? false }
  private var stopFailed: Bool { action.outcome?.stopFailed ?? false }
  @State private var read: LessonRead?
  @State private var lessonKind = GenerationWait.Kind.lesson
  /// The block whose lesson this screen showed being written.
  @State private var waitedFor: String?
  /// The goal's warm-up deck, while the lesson written is its first.
  @State private var warmUp: FirstLessonWarmUp?
  @State private var isReviewIntroOpen = false
  @AccessibilityFocusState private var isStartFocused: Bool

  init(
    day: StudyDay, sessionID: String?, goalID: String?, story: StoryEnd?,
    testOut: (chapterID: String, isNextChapter: Bool)? = nil, onLeave: (() -> Void)? = nil
  ) {
    self.day = day
    self.sessionID = sessionID
    self.goalID = goalID
    self.story = story
    self.testOut = testOut
    self.onLeave = onLeave
  }

  /// The step a tap on another screen asked for, until it's done; else the day's next.
  private var next: StudyBlock? {
    router.playback.nextBlock(in: day)
  }

  var body: some View {
    // The session never opens the lesson on its own: moving on only takes the card away. It says
    // the lesson is ready itself.
    WaitHold(surface: .lessonWait, isReady: !isLessonWorkRunning, announcement: nil) { stage in
      stop(stage)
    } onMoveOn: {
      if isWrittenWhileWaiting {
        isStartFocused = true
      }
    }
    .taskThroughPush(
      id: FollowedLesson(
        lessonID: next?.lessonId, snapshot: next?.lesson, writing: writing, waits: waits)
    ) {
      await followLesson()
    }
    .onChange(of: isLessonWorkRunning, initial: true) { _, running in
      if running {
        waitedFor = next?.id
      }
    }
    .onChange(of: isWrittenWhileWaiting) { _, written in
      if written {
        offerWrittenLesson()
      }
    }
    .announcesStatus(notWrittenLine)
    .onDisappear {
      action.leave()
      isOpening = false
      isStopping = false
    }
  }

  private func stop(_ stage: WaitStage) -> some View {
    let held: WaitHolding? =
      switch stage {
      case .waiting(let holding?) where isWrittenWhileWaiting:
        WaitHolding {
          holding.moveOn()

          if let next {
            open(next)
          }
        }
      default: nil
      }
    let deckID: String? =
      switch stage {
      case .waiting: warmUpDeckID
      case .ready: nil
      }

    return NextStopWait(
      dots: story?.dots,
      kind: lessonKind, deckID: deckID, goalID: day.goalId, held: held,
      isWritten: lessonStatus == .ready,
      isWaiting: isLessonWorkRunning || held != nil, note: failureNote
    ) { isPane in
      daySoFar(isPane: isPane)
    } upNext: {
      upNext
    } actions: {
      actions(isHeld: held != nil)
    }
  }

  /// Only for the lesson being written, never one that failed or can't be written.
  private var warmUpDeckID: String? {
    guard let warmUp, warmUp.lessonID == next?.lessonId, !isLessonUnavailable, !isLessonFailed
    else {
      return nil
    }

    return warmUp.deckID
  }

  /// Main's `DayLine`: the day as a line of stops, the next one large and how it stands.
  private func daySoFar(isPane: Bool) -> some View {
    Section {
      DayLine(day: day, next: next, state: stopState, arrives: story?.arrives ?? false)
    }
    .listRowBackground(Color.clear)
  }

  private var stopState: StopsLine.NextState {
    if held != nil { return .locked }
    if case .refused = writing { return .locked }
    if isLessonFailed || failed { return .failed }
    if isLessonWorkRunning { return .waiting }
    return .ready
  }

  @ViewBuilder
  private var upNext: some View {
    if let next {
      let showsReviewIntro = next.kind == .review && next.maps == nil

      if let held {
        // Main's `LockedWords`: the cap's words take the title's place, and what stays free is a
        // row that opens it. Kind and minutes come back only once the lesson opens again.
        Section {
          LimitClock(limit: held) { now in
            let words = held.words(.lessons, now: now)

            UpNextTitle(
              block: next, line: words.line.map { String(localized: $0) },
              title: words.title.map { Text($0) }, showsKicker: held.isOpen(at: now))
          }
        }
        .listRowBackground(Color.clear)

        if let alternative {
          Section {
            FreeStepRow(block: alternative, isOpening: isOpening) {
              open(alternative)
            }
          }
        }
      } else {
        Section {
          UpNextTitle(
            block: next,
            line: showsReviewIntro && !next.capsules.isEmpty
              && ReviewIntro.isEarly(goalID: goalID)
              ? ReviewIntro.earlyLine : next.detail)

          if let lessonLine {
            lessonLine
          }

          if showsReviewIntro {
            ReviewIntro(block: next, isOpen: $isReviewIntroOpen)
          }

          if let testOut, lesson.canStart, !isLessonWorkRunning {
            TestOutLine(isNextChapter: testOut.isNextChapter) {
              router.open(.testOut(chapterId: testOut.chapterID))
            }
          }
        }
        .listRowBackground(Color.clear)
      }

      if held != nil {
        EmptyView()
      } else if case .refused(let refusal) = writing {
        Section {
          LessonUnavailableView(refusal: refusal, isNotice: true) {
            open(next)
          }
        }
      } else if isSetAside {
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
      } else if isLessonFailed {
        Section {
          GenerationFailureNotice(failure: .generation, isActing: isOpening) {
            open(next)
          }
          .environment(\.barHoldsMainAction, alternative != nil)
        }
      }
    }
  }

  /// The bottom bar's buttons: "Stop for today", then the main action. A held wait pins its own way
  /// to the lesson instead of the main button.
  @ViewBuilder
  private func actions(isHeld: Bool) -> some View {
    if let back = story?.back {
      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
        action: back)
    }

    // Main's `canStop`: a day with nothing done has nothing to stop.
    if let sessionID, day.sessionBar.completed > 0 {
      BusyButton(isBusy: isStopping) {
        stop(sessionID: sessionID)
      } label: {
        Text("Stop for today", tableName: "Session", comment: "Ends the session for today")
      }
      .buttonStyle(.outline)
      .disabled(isOpening)
      .containerValue(\.staysInBarRow, true)
    }

    if held?.offersSubscription == true {
      SubscribeButton()
        .buttonStyle(.mainAction)
    } else if held != nil {
      EmptyView()
    } else if let alternative, isLessonWorkRunning || isLessonUnavailable || isLessonFailed {
      mainButton(alternativeTitle(alternative), block: alternative)
    } else if let next, lesson.canStart, !isHeld {
      mainButton(continueTitle, block: next)
        .accessibilityFocused($isStartFocused)
    }
  }

  /// What a tap couldn't do, over the bar's buttons.
  private var failureNote: BarNote? {
    if stopFailed {
      return BarNote(
        LocalizedStringResource(
          "We couldn't stop for today. Try again.", table: "Session",
          comment: "Stopping for today failed"))
    }

    return failed
      ? BarNote(
        LocalizedStringResource(
          "We couldn't open the next step. Try again.", table: "Session",
          comment: "Opening the next step failed"))
      : nil
  }

  /// A cap holding the next lesson, until it opens again: the one a start was refused with, or the
  /// one core holds the day's next block by. A guest's keeps the notice that asks for the account.
  private var held: HelpLimit? {
    guard let limit = refusedLimit ?? dayHold, !limit.isOpen(at: .now), !limit.needsAccount
    else { return nil }

    return limit
  }

  private var refusedLimit: HelpLimit? {
    guard case .refused(let refusal) = writing, case .limitReached = refusal else { return nil }
    return refusal.limit
  }

  private var dayHold: HelpLimit? {
    guard let next, next.position == day.nextPosition else { return nil }
    return day.held?.helpLimit
  }

  private var writing: LessonWriting? {
    next.flatMap(today.writing(for:))
  }

  private var lesson: NextStopLesson {
    NextStopLesson(block: next, read: read, writing: writing)
  }

  private var lessonStatus: LessonStatus? { lesson.status }
  private var isSetAside: Bool { lesson.isSetAside }
  private var isLessonWorkRunning: Bool { lesson.isWriting }
  private var isLessonUnavailable: Bool { lesson.isUnavailable }
  private var isLessonFailed: Bool { lesson.isFailed }

  /// Offered, never opened on its own: the learner may be reading, or doing what "While you wait"
  /// offered.
  private var isWrittenWhileWaiting: Bool {
    lessonStatus == .ready && waitedFor != nil && waitedFor == next?.id
  }

  private var notWrittenLine: String? {
    if case .refused(let refusal) = writing {
      return LessonUnavailableView(refusal: refusal) {}.said
    }

    return isSetAside ? [Self.setAsideTitle, Self.setAsideReason].joinedSentences() : nil
  }

  private static let setAsideTitle = String(
    localized: "This lesson isn't available", table: "Session",
    comment: "A lesson its quality checks set aside")

  private static let setAsideReason = String(
    localized: "Your plan goes on without it.",
    table: "Session", comment: "A lesson its quality checks set aside")

  private var continueTitle: Text {
    next?.status == .active
      ? Text("Continue", tableName: "Session", comment: "Opens the session's next block")
      : Text(
        "Start", tableName: "Session",
        comment: "[start-button] Opens the session's next block, not begun yet")
  }

  /// A verb for what the learner can do meanwhile; only a challenge needs its name.
  private func alternativeTitle(_ block: StudyBlock) -> Text {
    if block.checkpoint != nil {
      return Text(
        "Start \(block.displayTitle)", tableName: "Session",
        comment:
          "[challenge-button] Starts another of the day's steps instead; the argument is its name")
    }

    return block.kind == .review
      ? Text("Review now", tableName: "Session", comment: "Starts the day's review instead")
      : Text("Practice now", tableName: "Session", comment: "Starts the day's practice instead")
  }

  private var lessonLine: AnyView? {
    guard next?.kind == .learn, !isSetAside else {
      return nil
    }

    if isWrittenWhileWaiting {
      return AnyView(
        Text(
          "Your lesson is ready.", tableName: "Session",
          comment: "A lesson written while the learner waited, offered with Start"))
    }

    guard isLessonWorkRunning else {
      return nil
    }

    return AnyView(
      Label {
        Text(lessonKind.writingNote)
      } icon: {
        ProgressView()
      }
      .foregroundStyle(.mutedForeground))
  }

  private var alternative: StudyBlock? {
    day.alternative.flatMap { $0.position == next?.position ? nil : $0 }
  }

  private func mainButton(_ title: Text, block: StudyBlock) -> some View {
    BusyButton(isBusy: isOpening) {
      open(block)
    } label: {
      title
    }
    .buttonStyle(.mainAction)
    .disabled(isStopping)
  }

  private func open(_ block: StudyBlock) {
    ReviewIntro.noteStart(of: block, goalID: goalID)
    isOpening = true
    action.run {
      var outcome: (failed: Bool, stopFailed: Bool) = (failed: false, stopFailed: false)

      let result = await opening(block)
      guard !Task.isCancelled else { return nil }
      isOpening = false

      switch result {
      case .done(.lessonWait):
        // What the tap was told is newer than any earlier read.
        read = nil
        waits += 1
      case .done(.session):
        // The session shows this step itself.
        onLeave?()
      case .done(.changed):
        break
      case .done(let destination) where !Task.isCancelled:
        onLeave?()
        router.openStudy(destination)
      case .done:
        break
      case .failed:
        outcome.failed = true
      case .obsolete:
        break
      }

      return outcome
    }
  }

  /// A day not opened yet opens with its next step, as Today's Start session does. A saved day opens
  /// the block shown, which may be drawn from Today's older read: a block finished elsewhere comes
  /// back to this screen instead of starting the one after it unseen.
  private func opening(_ block: StudyBlock) async -> MutationResult<StudyDestination> {
    guard let sessionID else {
      guard let view = today.day else {
        return .obsolete
      }

      return await today.open(block, as: .next, in: view)
    }

    return await today.open(block, as: .block, sessionID: sessionID)
  }

  /// VoiceOver says it however busy it is. It lands on Start once the wait moves on, so a learner
  /// still on the card can't open the lesson with a tap meant for an answer.
  private func offerWrittenLesson() {
    var announcement = AttributedString(
      String(
        localized: "Your lesson is ready.", table: "Session",
        comment: "A lesson written while the learner waited, offered with Start"))
    announcement.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(announcement).post()
  }

  private func stop(sessionID: String) {
    isStopping = true
    action.run {
      var outcome: (failed: Bool, stopFailed: Bool) = (failed: false, stopFailed: false)

      let result = await store.stop(sessionID: sessionID, in: router.playback)
      guard !Task.isCancelled else { return nil }
      if case .failed = result {
        outcome.stopFailed = true
      }

      isStopping = false
      if case .done = result { onLeave?() }

      return outcome
    }
  }

  /// A lesson its checks set aside is never written, so it isn't read again.
  private func followLesson() async {
    guard let next, next.kind == .learn, let lessonID = next.lessonId else {
      return
    }

    while lessonStatus != .ready, !isSetAside {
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

      guard lessonStatus != .ready, !isSetAside else {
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

    guard let status = LessonStatus(rawValue: readiness.status.rawValue) else {
      return
    }

    let shown = (lessonStatus, isSetAside)
    read = LessonRead(lessonID: lessonID, status: status, setAside: readiness.setAside)

    if shown != (lessonStatus, isSetAside) {
      store.lessonChanged()
    }
  }
}

/// The next stop's lesson being written as a wait: its strip over the quiz while the goal's deck
/// deals, the lesson's writing one tap away.
private struct NextStopWait<DaySoFar: View, UpNext: View, Actions: View>: View {
  let dots: StepDots?
  let kind: GenerationWait.Kind
  let deckID: String?
  let goalID: String?
  let held: WaitHolding?
  let isWritten: Bool
  /// The lesson is written, or written and held for a learner who played.
  let isWaiting: Bool
  let note: BarNote?
  /// Says whether the day so far stands on a pane of its own.
  @ViewBuilder let daySoFar: (_ isPane: Bool) -> DaySoFar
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

    PaneSplit {
      ZoonkList {
        daySoFar(true)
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
        daySoFar(false)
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

/// A day read again can say the lesson moved on, so the follow starts over from it.
private struct FollowedLesson: Equatable {
  let lessonID: String?
  let snapshot: StudyBlock.Lesson?
  let writing: LessonWriting?
  let waits: Int
}

private struct FirstLessonWarmUp {
  let lessonID: String
  let deckID: String
}

extension GenerationWait.Kind {
  /// The next stop's line while its lesson is written: nothing else on it names a challenge.
  fileprivate var writingNote: LocalizedStringResource {
    switch self {
    case .challenge:
      LocalizedStringResource(
        "It starts here when it's ready.", table: "Session",
        comment: "A challenge whose questions are being made")
    default:
      LocalizedStringResource(
        "Your lesson is usually ready in a few minutes.", table: "Session",
        comment: "A lesson being written")
    }
  }
}

/// Main's `StopWords` heading: the stop's kind (unless its title says it) beside its minutes, then
/// its title and its one line.
private struct UpNextTitle: View {
  let block: StudyBlock
  let line: String?
  /// In the stop's title's place, such as the words of a cap that holds it.
  var title: Text?
  /// Held, the kind and minutes would belong to a lesson the screen doesn't offer.
  var showsKicker = true

  var body: some View {
    let kind = block.learnKind.name

    VStack(alignment: .leading, spacing: 12) {
      if showsKicker {
        HStack(alignment: .center, spacing: 12) {
          if kind != block.displayTitle {
            Chip(Text(kind))
          }

          Spacer(minLength: 0)

          Text(studyDuration(minutes: block.estimatedMinutes))
            .typeStyle(.data)
            .monospacedDigit()
            .foregroundStyle(.mutedForeground)
        }
      }

      (title ?? Text(block.displayTitle))
        .typeStyle(.heroTitle)
        .accessibilityAddTraits(.isHeader)

      if let line {
        Text(line)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    // The list sized it short at accessibility sizes and cut the title to one line.
    .fixedSize(horizontal: false, vertical: true)
    .layoutBlock(.card)
  }
}

/// Main's `FreeStep`: what stays free while a cap holds the next lesson, as a row that opens it.
private struct FreeStepRow: View {
  let block: StudyBlock
  let isOpening: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      LabeledContent {
        if isOpening {
          ProgressView()
        } else {
          Text(studyDuration(minutes: block.estimatedMinutes))
            .monospacedDigit()
        }
      } label: {
        Label {
          Text(block.displayTitle)
        } icon: {
          KindMark(kind: block.learnKind)
        }
      }
    }
    .disabled(isOpening)
  }
}
