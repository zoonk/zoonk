import SwiftUI

/// A lesson's set: the bridge, the playing, and what was played.
struct PlayPractice: View {
  @Environment(\.scenePhase) private var scenePhase
  @State private var set: PlaySet
  @AppStorage(ListenedOnDevice.key) private var hasListened = false

  let store: LessonPlayerStore
  let state: LessonPlayerState
  let step: LessonStep
  let content: ActivityStepContent
  let score: PlayScore

  init(
    store: LessonPlayerStore, state: LessonPlayerState, step: LessonStep,
    content: ActivityStepContent, score: PlayScore
  ) {
    self.store = store
    self.state = state
    self.step = step
    self.content = content
    self.score = score
    let kept: PlayWork? = store.work(for: step.id, round: state.rounds[step.id] ?? 0)
      .value(PlayWork.draftKey)
    _set = State(initialValue: PlaySet(score: score, work: kept))
  }

  var body: some View {
    Group {
      if state.practiceView == .bridge {
        bridge
      } else if state.practiceView == .debrief || set.session.stage == .done {
        result
      } else {
        PlaySetScreen(set: set)
      }
    }
    .followsLeftHanded()
    .onAppear {
      store.isSpread = false
      set.onWork = { store.keepSet($0, for: step.id, isMidPart: $1) }
      set.onDone = send
      sendUnsent()
    }
    .onChange(of: state.drafts[step.id]) {
      if set.restore(work.value(PlayWork.draftKey)) { sendUnsent() }
    }
    .onDisappear { set.leave() }
    .onChange(of: scenePhase) { _, phase in
      if phase == .background { set.pause() }
    }
  }

  private var work: ActivityWork {
    store.work(for: step.id, round: store.state?.rounds[step.id] ?? 0)
  }

  private func send(_ done: PlayWork) {
    guard let answer = try? ActivityAnswer.played(done.played(score)) else { return }
    store.select(.activity(answer))
    check()
  }

  /// A set that ended before its result was saved opens on it, and sends it again.
  private func sendUnsent() {
    if set.session.stage == .done, state.practiceView == .exercise, state.phase == .playing {
      send(set.session.work)
    }
  }

  private func check() {
    Task { await store.check() }
  }

  @ViewBuilder
  private var bridge: some View {
    if let practice = content.practice {
      LessonPage(store: store) {
        VStack(alignment: .leading, spacing: 8) {
          Chip(Text("In practice", tableName: "Player", comment: "Introduction to a hands-on task"))
          LessonQuestionText(text: practice.bridge.title)
        }
        LessonRichText(practice.bridge.text).typeStyle(.lessonText)
        PlayBridgePicture(score: score)
      }
      .bottomBar(note: hasListened ? nil : .microphone) {
        StepBackButton(label: Text("Previous screen", tableName: "Player")) { store.goBack() }
          .disabled(!state.canGoBack)
        Button {
          start(along: true)
        } label: {
          Text(PlayWords(score).playAlong)
        }
        .buttonStyle(.outline)
        Button {
          start(along: false)
        } label: {
          TaskActionLabel(
            title: LocalizedStringResource(
              "Start", table: "Player", comment: "[start-button] Starts a practice"))
        }
        .keyboardShortcut(.defaultAction)
        .buttonStyle(.mainAction)
        .barMainAction()
        LessonAskButton(store: store, canOffer: false)
      }
      .lonePage()
    }
  }

  private func start(along: Bool) {
    store.continueLesson()
    set.start(along: along)
  }

  private var played: PlayedSet? {
    if case .activity(let answer) = state.answers[step.id] { answer.played } else { nil }
  }

  private var result: some View {
    let kept: PlayWork? = work.value(PlayWork.draftKey)
    let listened = played?.listened ?? kept?.listened ?? true
    let isChecked = state.practiceView == .debrief

    return LessonPage(store: store) {
      QuestionTitle(text: String(localized: PlayWords(score).done(listened: listened)))
      PlayedStrips(score: score, marks: kept.flatMap { $0.fits(score) ? $0.marks : nil })

      if isChecked, let explanation = content.check.explanation {
        LessonRichText(explanation).typeStyle(.lessonText)
      }
    }
    .bottomBar(note: .lessonCheck(failed: state.checkFailed, slow: false)) {
      StepBackButton(label: Text("Previous screen", tableName: "Player")) { store.goBack() }
        .disabled(!state.canGoBack || state.phase == .checking)

      if isChecked {
        Button {
          store.repeatPractice()
          set.start(again: true)
        } label: {
          Text(PlayWords.again)
        }
        .buttonStyle(.outline)
      }

      BusyButton(isBusy: state.phase == .checking) {
        if isChecked { store.continueLesson() } else { check() }
      } label: {
        TaskActionLabel(
          title: state.checkFailed
            ? LocalizedStringResource("Try again", table: "Player")
            : LocalizedStringResource("Continue", table: "Player"))
      }
      .keyboardShortcut(.defaultAction)
      .buttonStyle(.mainAction)
      .barMainAction()
      LessonAskButton(store: store, canOffer: false)
    }
    .lonePage()
  }
}
