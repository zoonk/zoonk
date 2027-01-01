import SwiftUI

@MainActor
final class LessonPlayerDependencies {
  let api: LessonPlayerAPI
  let cache: AppCache
  let preferences: Resource<LearningPreferences>
  let saveSounds: @MainActor (Bool) async -> Bool
  /// False when it didn't save.
  let saveReadingScript: @MainActor (ReadingScript, _ language: String) async -> Bool
  let blockFinished: @MainActor (_ sessionID: String, BlockMoment) -> Void
  let runStarting: @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void
  /// Starts a set's stop, as Learn's tap does, and says what opens it.
  let startStop: @MainActor (StopPlace) async -> MutationResult<StudyDestination>
  private var lessons: [String: Resource<LessonLoad>] = [:]

  init(
    api: LessonPlayerAPI, cache: AppCache, preferences: Resource<LearningPreferences>,
    saveSounds: @escaping @MainActor (Bool) async -> Bool,
    saveReadingScript: @escaping @MainActor (ReadingScript, String) async -> Bool,
    blockFinished: @escaping @MainActor (_ sessionID: String, BlockMoment) -> Void,
    runStarting: @escaping @MainActor (_ lessonID: String) -> @MainActor (_ saved: Bool) -> Void,
    startStop: @escaping @MainActor (StopPlace) async -> MutationResult<StudyDestination>
  ) {
    self.api = api
    self.cache = cache
    self.preferences = preferences
    self.saveSounds = saveSounds
    self.saveReadingScript = saveReadingScript
    self.blockFinished = blockFinished
    self.runStarting = runStarting
    self.startStop = startStop
  }

  func apply(
    _ answer: Components.Schemas.TeachingChangeDecision, in lessonId: String, to stepId: String
  ) {
    for resource in lessons.values {
      guard case .ready(let lesson) = resource.value, lesson.id == lessonId else { continue }
      resource.update { $0.applying(answer, to: stepId) }
      if answer.change.status == .undone { resource.invalidate() }
    }
  }

  /// A host that plays the lesson its own way, as an explanation, reshapes what's played; the tutor's
  /// suggestions still come with the lesson.
  func lesson(id: String, hostedAs host: LessonHost? = nil) -> Resource<LessonLoad> {
    let key = host.map { "\($0.title):\(id)" } ?? id
    // A lesson follows the learner's goals and active goal: a language plan's skipped activities, and
    // the active goal's versions for a lesson in no plan. A language lesson opens with the words due
    // back, which every lesson, Review and notebook answer can move.
    return lessons.kept(key) {
      cache.resource(
        audience: .viewer, domains: [.goals, .learnerModel, .learningProfile, .lessonProgress(id)]
      ) { [api] session in
        let load = try await api.getLesson(id: id, token: session?.bearerToken)
        guard let host, case .ready(let lesson) = load else { return load }
        return .ready(
          PlayableLesson(
            id: lesson.id, title: host.title, language: lesson.language,
            targetLanguage: lesson.targetLanguage, chapterTitle: lesson.chapterTitle,
            steps: host.steps, drawing: host.drawing, icons: host.icons, summary: lesson.summary,
            tutorSuggestions: lesson.tutorSuggestions,
            appliedFigures: lesson.appliedFigures, pendingChangeId: lesson.pendingChangeId))
      }
    }
  }
}

/// What a host plays of a lesson: an explanation goes by its question's title, as Learn names it,
/// and leaves out the summary it shows as its recap.
struct LessonHost: Sendable {
  let title: String
  let steps: [LessonStep]
  var drawing: LessonDrawing?
  var icons: [String: LessonIcon?]?
}

extension EnvironmentValues {
  @Entry var lessonPlayer: LessonPlayerDependencies?
}

struct LessonPlayerScreen: View {
  @Environment(\.lessonPlayer) private var player
  @Environment(\.spokenAnswerRecording) private var recording

  let lessonId: String
  var sessionId: String?
  var fromCatalog = false
  var activated = false
  var blockId: String?
  var stop: StopPlace?
  var firstAnswer: String?
  var tried: TriedLesson?
  var goalId: String?
  var host: LessonHost?
  var ending: LessonEndSlot?
  @Environment(AppRouter.self) private var router

  var body: some View {
    if let player {
      LessonPlayerContent(store: store(player), ending: ending, isHosted: host != nil)
        .id(lessonId)
    }
  }

  private func store(_ player: LessonPlayerDependencies) -> LessonPlayerStore {
    let router = router
    var opensStop: (@MainActor () async -> MutationResult<StudyDestination>)?

    if let stop {
      opensStop = { await player.startStop(stop) }
    }

    return LessonPlayerStore(
      lessonId: lessonId, studySessionId: sessionId, fromCatalog: fromCatalog, tried: tried,
      startsForGoalID: goalId ?? tried?.goalID, firstAnswer: firstAnswer, activated: activated,
      api: player.api, cache: player.cache, preferences: player.preferences,
      saveSounds: player.saveSounds, saveReadingScript: player.saveReadingScript,
      lessonResource: player.lesson(id: lessonId, hostedAs: host),
      canRecord: recording.input != nil, blockFinished: player.blockFinished,
      lessonFinished: router.ratings.lessonFinished, runStarting: player.runStarting,
      blockId: blockId, opensStop: opensStop,
      opensElsewhere: { destination in
        // What the stop opens instead starts from Learn, as the tap would have opened it.
        router.showRoot(of: .learn)
        router.openStudy(destination)
      })
  }
}

private struct LessonPlayerContent: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.lessonAudio) private var audio
  @Environment(\.imageLoader) private var images
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var learnerSummary: LearnerSummaryStore?
  @Environment(GoalContentStore.self) private var goalContent
  @Environment(SavedLessonsStore.self) private var savedLessons: SavedLessonsStore?
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(ReadyLessonsStore.self) private var readyLessons
  @State private var store: LessonPlayerStore
  let ending: LessonEndSlot?
  /// True where a host plays the lesson its own way, as an explanation: it saves no lesson and
  /// reports no screen, as main's.
  let isHosted: Bool
  @State private var answerOptions: [LessonAnswerOption] = []
  @State private var playing: PlayingSetKey.Playing?
  @State private var isLeaving = false
  @State private var reviewed = false
  @State private var isShowingMap = false
  /// The screen the open form reports, kept while it's open, so the next screen doesn't change it.
  @State private var reportedStep: FeedbackContext?
  @State private var soundSave = VisitRequest<Bool>()
  /// A tap that writes, reads or opens a lesson that isn't written yet, which can wait for minutes.
  @State private var waits = ScreenTasks()
  @State private var soundOwner = UUID().uuidString

  init(store: LessonPlayerStore, ending: LessonEndSlot?, isHosted: Bool) {
    _store = State(initialValue: store)
    self.ending = ending
    self.isHosted = isHosted
  }

  private var skipSource: StudySkipSource? {
    store.blockId.map { .task(blockID: $0) }
  }

  var body: some View {
    NavigationStack {
      content
        .background(Color(.background).ignoresSafeArea())
        .simultaneousGesture(TapGesture().onEnded { store.act() })
        .onKeyPress(phases: .down) { press in
          if press.key != .tab && press.key != .escape { store.act() }
          return .ignored
        }
        // Main's task header: the title in the bar, the lesson's segments under it.
        .taskProgressBar(
          segments.map {
            TaskSegments(
              segments: $0,
              label: Text(
                "Lesson progress", tableName: "Player"),
              value: Text(
                store.state?.progress ?? 0, format: .share()))
          }
        )
        // A story's dots take the bar's middle, as main's story frame has them.
        .taskTitle(
          !endShowsTitle && !isInStory && !isUnwritten ? title : nil, name: title,
          reservesActions: true
        )
        .toolbar(removing: isUnwritten ? .title : nil)
        .taskClose { closeButton }
        .onPreferenceChange(LessonAnswerOptionKey.self) { answerOptions = $0 }
        .onPreferenceChange(PlayingSetKey.self) { playing = $0 }
        .studySkipOptions(
          store.state?.phase == .completed ? nil : skipSource,
          showsOptions: store.screen == .playing && store.state != nil && !isRefused && !isInStory,
          label: Text("Screen options", tableName: "Player")
        ) {
          if let state = store.state {
            screenMenuItems(state)
          }
        }
        // After the options: iOS 26 draws the last toolbar's buttons first, and the "…" goes at the end.
        .toolbar {
          if showsUnsavedAnswers {
            ToolbarItem(placement: .primaryAction) {
              UnsavedAnswersButton()
            }
          }

          if let save = lessonSave {
            ToolbarItem(placement: .primaryAction) {
              LessonSaveButton(target: save.target, goalId: save.goalId, server: save.saved)
            }
          }
        }
        .lessonSaveVisit()
    }
    .presentsSheet(isPresented: isShowingExplainSheet, onDismiss: store.explainSheetClosed) {
      if let state = store.state, let step = state.currentStep, let shown = ShownVerdict(state) {
        VerdictExplainSheet(close: store.closeExplain) {
          LessonExplainView(shown: shown, store: store, recap: state.recap)
        } bar: {
          LessonActionBar(
            store: store, state: state, step: step, promptAudio: store.promptAudio.prompt,
            isInExplain: true)
        }
        .environment(store.work(for: step.id, round: state.rounds[step.id] ?? 0))
        .environment(store.promptAudio)
      }
    }
    .presentsSheet(isPresented: isShowingAskSheet) {
      LessonAskPanel(store: store, isBeside: false, practice: deferredStep)
        .zoonkSheet()
    }
    .presentsSheet(isPresented: $isShowingMap) {
      if let lesson = store.lesson, let summary = lesson.summary {
        LessonMapSheet(title: lesson.title, summary: summary)
          .zoonkSheet()
      }
    }
    .playsVideos(about: store.lesson?.title ?? "", from: .zoonkSite)
    .reportProblemSheet($reportedStep)
    .alert(
      Text(
        "Couldn’t save", tableName: "Player", comment: "Title of an error saving a lesson setting"),
      isPresented: settingSaveFailed
    ) {
    } message: {
      Text(
        "Check your connection and try again.", tableName: "Player",
        comment: "Explains a failed save")
    }
    .reportsShownFailure(.change, when: settingSaveFailed.wrappedValue)
    // A lesson opened while the saved session is still being checked waits for it, so it reads once.
    .task(id: session.state == .restoring ? nil : session.authenticatedSession?.bearerToken ?? "") {
      guard session.state != .restoring else {
        return
      }

      store.playable = activityRenderers.playable
      await store.load()
    }
    .task(id: [store.pendingChangeId, store.state?.currentStep?.id]) {
      await store.followDrawings()
    }
    // Per opening: a lesson written on the learner's tap opens after `load()` has returned.
    .task(id: store.openedAt) {
      await store.followLatePictures()
    }
    .task(id: store.openedAt) {
      await store.loadExampleLines()
    }
    // A visitor who starts the lesson as a guest gets the session first and the summary after it.
    .onChange(of: learnerSummary?.summary.value?.identity.isAnonymous, initial: true) {
      _, isAnonymous in
      store.isGuest = isAnonymous == true
    }
    .onChange(of: holdsFirstLesson, initial: true) { _, holds in
      store.holdsWritten = holds
    }
    .loads(activeSetup.map { [$0] } ?? [], refreshable: false)
    .loads(
      activeSetup?.value.map { [readyLessons.lessons(ReadyLessonsQuery(goalID: $0.goal.id))] }
        ?? [],
      refreshable: false
    )
    .onChange(of: learnerSummary?.summary.value?.activeGoalID, initial: true) { _, goalID in
      store.goalID = goalID

      if scenePhase == .active {
        store.reportFirstScene()
      }
    }
    .onChange(
      of: FirstScene(shown: store.state?.currentStep != nil, phase: scenePhase), initial: true
    ) {
      _, scene in
      if scene.shown, scene.phase == .active {
        store.reportFirstScene()
      }
    }
    .environment(\.lessonAudio, sounds)
    .environment(\.drawingStage, store.drawing)
    .environment(\.lessonIcons, store.drawing?.book.icons ?? store.lesson?.icons ?? [:])
    .task(id: store.drawing?.book.id) { await store.drawing?.load(from: images) }
    .onChange(of: store.state?.currentStep?.id) { sounds.stop() }
    .saysScreens(of: store)
    // From here rather than the stage, which is made anew as a lesson comes back from its end.
    .announcesStatus(store.state?.noticeLine)
    .announcesStatus(
      showsUnsavedAnswers
        ? String(
          localized: "Not saved yet", table: "Player")
        : nil
    )
    .onReconnect {
      store.sendUnsaved()
      Task { await store.retryFailedFinish() }
    }
    .onAppear { store.setVisible(scenePhase == .active) }
    .onChange(of: scenePhase) { _, phase in
      store.setVisible(phase == .active)
      switch phase {
      case .active:
        store.sendUnsaved()
        Task { await store.retryFailedFinish() }
        waits.run { await store.readFailedWritingAgain() }
      case .background: store.reportAbandonment()
      default: break
      }
    }
    .onDisappear {
      store.setVisible(false)
      soundSave.leave()
      waits.cancel()
      store.leave()
      store.reportAbandonment()
    }
  }

  private var settingSaveFailed: Binding<Bool> {
    Binding {
      store.settingSaveFailed || soundSave.outcome == false
    } set: { isShown in
      if !isShown {
        store.settingSaveFailed = false
        soundSave.outcome = nil
      }
    }
  }

  private var sounds: LessonAudio {
    audio.owned(by: soundOwner)
  }

  /// The active goal's setup, read only while this lesson waits: is this its lesson 1?
  private var activeSetup: Resource<GoalOnboarding>? {
    guard case .waiting = store.screen, let goalID = learnerSummary?.summary.value?.activeGoalID
    else { return nil }
    return onboarding.onboarding(goalID: goalID)
  }

  /// Main's: only a goal's lesson 1, asked for, with lessons to try, waits for Start.
  private var holdsFirstLesson: Bool {
    guard let setup = activeSetup?.value, setup.firstLesson?.value1.id == store.lessonId else {
      return false
    }
    return readyLessons.lessons(ReadyLessonsQuery(goalID: setup.goal.id)).value?.lessons.isEmpty
      == false
  }

  private var deferredStep: LessonStep? {
    guard !reviewed, let open = store.lesson?.deferredPractice else { return nil }
    return store.state?.steps[open.stepId]
  }

  @ViewBuilder
  private var content: some View {
    if holdsLessonOne, case .waiting(let outline, let writing) = store.screen {
      WaitHold(isReady: writing == .written, announcement: .lessonOneReady) { stage in
        switch stage {
        case .waiting(let holding):
          FirstLessonWaitView(
            outline: outline, writing: writing,
            progress: store.writingProgress, goalID: store.goalID,
            holding: holding
          ) {
            waits.run { await store.writeLesson() }
          }
          .lonePage()
        case .ready:
          PageLoading()
        }
      } onMoveOn: {
        waits.run { await store.open() }
      }
    } else {
      screen
    }
  }

  @ViewBuilder
  private var screen: some View {
    switch store.screen {
    case .loading:
      PageLoading()
    case .failed:
      LessonUnavailableView(refusal: .failed) {
        waits.run { await store.load() }
      }
      .lonePage()
    case .notFound:
      LessonUnavailableView(refusal: .notFound, retry: {})
        .lonePage()
    case .updateNeeded:
      PageLoadFailure(label: { EmptyView() }, retry: {})
        .environment(\.needsLatestApp, true)
    case .setupRequired(let goalID):
      PageLoading()
        .onAppear {
          router.dismissTask()
          if let goalID {
            router.open(.goalSetup(goalId: goalID))
          } else {
            router.showRoot(of: .learn)
          }
        }
    case .sessionRequired(let outline):
      LessonGuestGateView(outline: outline)
        .lonePage()
    case .waiting(let outline, let writing):
      LessonWaitingView(
        outline: outline, writing: writing,
        progress: store.writingProgress, alternative: store.alternative, goalID: store.goalID
      ) {
        waits.run { await store.writeLesson() }
      }
      .lonePage()
    case .playing:
      if let state = store.state?.showingAttemptInView() {
        if case .refused(let refusal) = state.run {
          LessonUnavailableView(refusal: refusal) {
            Task { await store.load() }
          }
          .lonePage()
        } else if state.phase == .completed, let completion = state.completion {
          let chapter = completionChapter(completion)
          let next = store.lesson.flatMap { chapter?.value?.nextPlannedLesson(after: $0.id) }
          LessonCompletionView(
            completion: completion, correct: state.score.correct, answered: state.score.answered,
            soundsEnabled: store.soundsEnabled,
            guestEnding: guestEnding, triedGoalID: store.tried?.goalID,
            chapterRoute: chapter?.value.map(chapterRoute),
            nextLessonID: next?.lessonId,
            isChapterLoading: chapter?.state == .idle || chapter?.state == .loading,
            lesson: store.lesson,
            ending: ending, dismissPlacementOffer: store.dismissPlacementOffer
          ) {
            Task { await store.finish() }
          } close: {
            dismiss()
          }
          .loads(chapter.map { [$0] } ?? [], refreshable: false)
        } else if state.phase == .map, let lesson = store.lesson, let summary = lesson.summary {
          LessonMapStage(store: store, state: state, title: lesson.title, summary: summary)
        } else {
          if let step = deferredStep, let open = store.lesson?.deferredPractice,
            case .activity(let content) = step.content,
            let fields = content.tool as? SketchFields
          {
            ReopenSketch(
              store: store, step: step, content: content, fields: fields, runId: open.runId,
              review: { reviewed = true })
          } else if let step = deferredStep, let open = store.lesson?.deferredPractice,
            case .activity(let content) = step.content,
            let fields = content.tool as? SpeakFields
          {
            SpeakPractice(
              store: store, state: state, step: step, content: content, fields: fields,
              reopened: open.runId, review: { reviewed = true })
          } else if let step = state.currentStep, case .activity(let content) = step.content,
            let fields = content.tool as? SpeakFields
          {
            SpeakPractice(store: store, state: state, step: step, content: content, fields: fields)
              .id(step.id)
          } else if let step = state.currentStep, case .activity(let content) = step.content,
            content.tool is PlayFields, let score = content.score
          {
            PlayPractice(store: store, state: state, step: step, content: content, score: score)
              .id(step.id)
          } else {
            LessonStageView(store: store, state: state)
              .keepsOpenedFolds()
              .onDisappear { sounds.stop() }
          }
        }
      }
    }
  }

  private func completionChapter(_ completion: LessonPlayerState.Completion) -> Resource<
    GoalChapter
  >? {
    guard ending == nil, !store.endsAsGuest, store.studySessionId == nil,
      completion.summary?.block == nil, completion.summary?.isFirstCompletion == true,
      let goalID = store.goalID, let chapterID = store.lesson?.chapterID
    else { return nil }

    return goalContent.chapter(goalId: goalID, chapterId: chapterID)
  }

  private func chapterRoute(_ chapter: GoalChapter) -> AppRoute {
    let id = chapter.chapter.chapterId
    return learnerSummary?.summary.value?.shownGoal?.kind == .language
      ? .languageUnit(chapterId: id) : .chapter(chapterId: id)
  }

  private var closeButton: some View {
    Button {
      if hasUnsentAnswer {
        isLeaving = true
      } else {
        router.leaveTask()
      }
    } label: {
      Label {
        Text("Close lesson", tableName: "Player", comment: "Button that closes the lesson")
      } icon: {
        Image(systemName: "xmark")
      }
    }
    .leavesOnEscape()
    // On the button, so the dialog comes from it.
    .confirmationDialog(
      Text(
        "Leave for now?", tableName: "Player"),
      isPresented: $isLeaving,
      titleVisibility: .visible
    ) {
      Button(role: .destructive) {
        router.leaveTask()
      } label: {
        Text(
          "Leave", tableName: "Player")
      }

      Button(role: .cancel) {
      } label: {
        Text(
          "Keep writing", tableName: "Player")
      }
    } message: {
      Text(
        "Your answer hasn’t been checked, so it won’t be kept.", tableName: "Player")
    }
  }

  /// Spread, Ask is a pane rather than an inspector: one presented while iPhone Duo is folded
  /// leaves the lesson running under it.
  private var isShowingAskSheet: Binding<Bool> {
    Binding {
      store.isAsking && !store.isSpread
    } set: { isShown in
      // SwiftUI also dismisses the sheet when the lesson spreads; Ask stays open beside it.
      if !isShown, !store.isSpread {
        store.isAsking = false
      }
    }
  }

  private var isShowingExplainSheet: Binding<Bool> {
    Binding {
      store.explaining != nil && !store.isSpread
    } set: { isShown in
      // The sheet also goes when the lesson spreads, and Explain stays open beside it.
      if !isShown, !store.isSpread {
        store.closeExplain()
      }
    }
  }

  private var guestEnding: LessonGuestEnding? {
    guard store.endsAsGuest || store.endsAsTried, let lesson = store.lesson else {
      return nil
    }

    return LessonGuestEnding(lessonTitle: lesson.title, fit: store.fit, isTried: store.endsAsTried)
  }

  @ViewBuilder
  private func screenMenuItems(_ state: LessonPlayerState) -> some View {
    if state.currentStep?.isPlaySet != true {
      Section {
        Label {
          Text(
            "Made with AI. It may contain mistakes.", tableName: "Player")
        } icon: {
          Image(systemName: "sparkles")
        }
      }
    }

    Toggle(
      isOn: Binding {
        store.soundsEnabled
      } set: {
        store.setSoundsEnabled($0, in: soundSave)
      }
    ) {
      Label {
        Text("Sounds", tableName: "Player")
      } icon: {
        Image(systemName: "speaker.wave.2")
      }
    }
    .disabled(store.savingSounds)

    if let scripts = store.lesson?.scripts, let other = scripts.other {
      Toggle(
        isOn: Binding {
          scripts.current == other.code
        } set: {
          store.readInOtherScript($0)
        }
      ) {
        Label {
          Text(
            "Latin letters", tableName: "Player",
            comment:
              "In the lesson's menu: shows a language such as Serbian in the Latin alphabet instead of Cyrillic"
          )
        } icon: {
          Image(systemName: "textformat")
        }
      }
      // An answer being checked comes back in the letters it was sent in, so the switch waits for it.
      .disabled(state.phase == .checking)
    }

    LessonAnswerOptionItems(options: answerOptions)

    if let playing {
      PlayMenuItems(set: playing.set)
    }

    if state.canSkipWriting {
      Button {
        store.skipWriting()
      } label: {
        Label {
          Text(
            "Skip writing questions today", tableName: "Player")
        } icon: {
          Image(systemName: "pencil.slash")
        }
      }
    }

    if state.canKnowThis {
      Button {
        store.knowThis()
      } label: {
        Label {
          Text(
            "I already know this", tableName: "Player")
        } icon: {
          Image(systemName: "bolt")
        }
      }
    }

    if state.phase == .completed, store.lesson?.summary != nil {
      Button {
        isShowingMap = true
      } label: {
        Label {
          Text(LessonMapView.name)
        } icon: {
          Image(systemName: ActionIcon.mindMap.rawValue)
        }
      }
    }

    if !isHosted, let step = state.currentStep {
      ReportProblemItem {
        reportedStep = FeedbackContext(
          contentID: step.id, contentKind: .step, screen: "lesson-step")
      }
    }
  }

  /// Main's story bar holds only the way out and the story's dots.
  private var isInStory: Bool {
    store.state?.phase == .completed && store.state?.completion?.status == .saved
  }

  /// A goal's lesson 1 being written over the lessons to try. A limit and a set-aside lesson say
  /// so on the lesson's own page.
  private var holdsLessonOne: Bool {
    guard store.holdsWritten, case .waiting(_, let writing) = store.screen else { return false }
    return [.writing, .written, .failed].contains(writing)
  }

  /// The lesson's own page while nobody has written it, whose stage has the title.
  private var isUnwritten: Bool {
    guard case .waiting = store.screen else { return false }
    return !holdsLessonOne
  }

  private var endShowsTitle: Bool {
    guard ending != nil, let state = store.state, state.phase == .completed else { return false }
    return state.completion?.status == .saving || state.completion?.status == .saved
  }

  private var title: Text {
    if let tune = playing?.set.tune {
      Text(verbatim: tune)
    } else if let lesson = store.lesson {
      Text(withSigns: lesson.title)
    } else if case .waiting(let outline, _) = store.screen {
      Text(withSigns: outline.title)
    } else {
      Text("Lesson", tableName: "Player", comment: "Names a lesson's screen until its title loads")
    }
  }

  private var showsUnsavedAnswers: Bool {
    store.screen == .playing && store.hasUnsavedAnswers
  }

  private var segments: [TaskSegment]? {
    guard let state = store.state, store.screen == .playing, state.phase != .completed, !isRefused
    else {
      return nil
    }

    return state.segments
  }

  /// Main's bookmark before "…", while playing. A save is made from the active
  /// goal, so there's none without one. It holds its place while the run says whether the learner
  /// saved the lesson (`saved` nil), so the bar never moves as it answers.
  private var lessonSave: (target: LessonSaveTarget, goalId: String, saved: Bool?)? {
    guard !isHosted, !isRefused, !isInStory, let goalId = store.goalID, let lesson = store.lesson
    else {
      return nil
    }

    return (
      LessonSaveTarget(lessonId: lesson.id, title: lesson.title, chapterTitle: lesson.chapterTitle),
      goalId, savedLessons?.runSaved(lessonId: lesson.id) ?? lesson.saved
    )
  }

  private var isRefused: Bool {
    if case .refused = store.state?.run { true } else { false }
  }

  /// Words on the screen stay protected until their check saves; every other answer is already kept.
  private var hasUnsentAnswer: Bool {
    guard let state = store.state, state.phase == .playing || state.phase == .checking,
      let text = state.currentAnswer?.text
    else {
      return false
    }

    return !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }
}

/// Quiet on purpose: the lesson goes on, and the answers go out again on their own.
private struct UnsavedAnswersButton: View {
  @State private var explains = false

  var body: some View {
    Button {
      explains = true
    } label: {
      Label {
        Text(
          "Not saved yet", tableName: "Player")
      } icon: {
        Image(systemName: "icloud.slash")
      }
    }
    .tint(.mutedForeground)
    .presentsPopover(isPresented: $explains) {
      Text(
        "Some answers aren’t saved yet. We’ll keep trying while this lesson is open.",
        tableName: "Player"
      )
      .typeStyle(.note)
      .padding()
      .frame(idealWidth: 280)
      .presentationCompactAdaptation(.popover)
      .zoonkStyles()
    }
  }
}

struct LessonAskPanel: View {
  @Environment(\.lessonTutor) private var tutor

  let store: LessonPlayerStore
  let isBeside: Bool
  var practice: LessonStep?

  var body: some View {
    if let panel = tutor.panel, let lesson = store.lesson {
      let stepId = practice?.id ?? store.state?.currentStep?.id
      let number =
        practice.flatMap { step in lesson.steps.firstIndex { $0.id == step.id } }
        ?? store.state?.position

      panel(
        LessonTutorScope(
          lessonId: lesson.id, stepId: stepId,
          stepNumber: stepId == nil ? nil : number.map { $0 + 1 },
          answer: practice == nil ? store.state?.answerInView : nil,
          quote: practice == nil
            ? store.state?.tutorQuote
            : practice?.tutorSubject.map { LessonTutorQuote(subject: $0) },
          stepIds: store.state?.lessonOrder ?? [], suggestions: lesson.tutorSuggestions,
          language: lesson.language, asksWhy: lesson.tutorAsksWhy,
          startingOffer: store.startingOffer(about: stepId)),
        isBeside)
    }
  }
}

private struct FirstScene: Equatable {
  let shown: Bool
  let phase: ScenePhase
}
