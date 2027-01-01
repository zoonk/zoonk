import SwiftUI

/// A lesson from its first screen to its end, in whichever app plays it. What's around the lesson
/// (its end, its gates, its own menu items) is the app's: each app defines `LessonAppViews`.
struct LessonPlayerView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.lessonAudio) private var audio
  @Environment(\.imageLoader) private var images
  let store: LessonPlayerStore
  let app: LessonAppViews
  @State private var answerOptions: [LessonAnswerOption] = []
  @State private var playing: PlayingSetKey.Playing?
  @State private var isLeaving = false
  @State private var reviewed = false
  @State private var isShowingMap = false
  @State private var soundSave = VisitRequest<Bool>()
  @State private var retries = ScreenTasks()
  @State private var soundOwner = UUID().uuidString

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
          !endShowsTitle && !(isInStory && app.endIsStory) && !isUnwritten && !isHeard
            ? title : nil,
          name: title, reservesActions: true
        )
        .toolbar(removing: isUnwritten || isHeard ? .title : nil)
        .taskClose { closeButton }
        .onPreferenceChange(LessonAnswerOptionKey.self) { answerOptions = $0 }
        .onPreferenceChange(PlayingSetKey.self) { playing = $0 }
        .lessonOptions(
          app, isShown: store.screen == .playing && store.state != nil && !isRefused && !isInStory,
          isCompleted: store.state?.phase == .completed,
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

          if app.savesLessons, !isRefused, !isInStory, let lesson = store.lesson {
            ToolbarItem(placement: .primaryAction) {
              app.saveButton(for: lesson)
            }
          }
        }
        .lessonSaves(app)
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
    .task(id: store.services.isRestoringSession ? nil : store.services.session?.id ?? "") {
      guard !store.services.isRestoringSession else {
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
    .task(id: store.openedAt) {
      await keepHeardLesson()
    }
    .environment(\.lessonAudio, sounds)
    .environment(\.drawingStage, store.drawing)
    .environment(\.lessonIcons, store.drawing?.book.icons ?? store.lesson?.icons ?? [:])
    .task(id: store.drawing?.book.id) { await store.drawing?.load(from: images) }
    .onChange(of: store.state?.currentStep?.id) { sounds.stop() }
    .playsVideos(about: store.lesson?.title ?? "", from: .zoonkSite)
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
      case .background: store.reportLeaving()
      default: break
      }
    }
    .onDisappear {
      store.setVisible(false)
      soundSave.leave()
      retries.cancel()
      store.leave()
      store.reportLeaving()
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

  private var deferredStep: LessonStep? {
    guard !reviewed, let open = store.lesson?.deferredPractice else { return nil }
    return store.state?.steps[open.stepId]
  }

  @ViewBuilder
  private var content: some View {
    switch store.screen {
    case .loading:
      PageLoading()
    case .failed:
      app.refused(.failed) {
        retries.run { await store.load() }
      }
      .lonePage()
    case .notFound:
      app.refused(.notFound) {}
        .lonePage()
    case .updateNeeded:
      PageLoadFailure(label: { EmptyView() }, retry: {})
        .environment(\.needsLatestApp, true)
    case .setupRequired:
      app.setupRequired
    case .sessionRequired(let outline):
      app.sessionRequired(outline)
        .lonePage()
    case .notWritten(let outline):
      app.notWritten(outline)
    case .playing:
      if let state = store.state?.showingAttemptInView() {
        if case .refused(let refusal) = state.run {
          app.refused(refusal) {
            Task { await store.load() }
          }
          .lonePage()
        } else if state.phase == .completed, let completion = state.completion {
          app.end(completion, state: state) {
            Task { await store.finish() }
          } close: {
            dismiss()
          }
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

  private var closeButton: some View {
    Button {
      if hasUnsentAnswer {
        isLeaving = true
      } else {
        app.leave(dismiss)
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
        app.leave(dismiss)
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

    if let step = state.currentStep {
      app.reportItem(for: step)
    }
  }

  /// Main's story bar holds only the way out and the story's dots.
  private var isInStory: Bool {
    store.state?.phase == .completed && store.state?.completion?.status == .saved
  }

  /// A child who doesn't read yet gets no title over the screen.
  private var isHeard: Bool {
    store.screen == .playing && store.state?.phase != .completed
      && store.state?.currentStep?.isHeard == true
  }

  /// A lesson that's heard is short and is nothing without its voice and pictures, so all of them are
  /// here if the signal goes.
  private func keepHeardLesson() async {
    let heard = (store.state?.steps.values).map { $0.filter(\.isHeard) } ?? []
    guard !heard.isEmpty else { return }
    await sounds.keep(heard.flatMap { $0.voice?.urls ?? [] })

    for step in heard {
      for picture in HeardPicture.all(of: step) {
        await images?.keep(picture)
      }
    }
  }

  private var isUnwritten: Bool {
    if case .notWritten = store.screen { app.unwrittenHasTitle } else { false }
  }

  /// An end that titles the screen with the lesson's own name, as main's `completionTitled`.
  private var endShowsTitle: Bool {
    guard app.endShowsTitle, let state = store.state, state.phase == .completed else {
      return false
    }
    return state.completion?.status == .saving || state.completion?.status == .saved
  }

  private var title: Text {
    if let tune = playing?.set.tune {
      Text(verbatim: tune)
    } else if let lesson = store.lesson {
      Text(withSigns: lesson.title)
    } else if case .notWritten(let outline) = store.screen {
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
