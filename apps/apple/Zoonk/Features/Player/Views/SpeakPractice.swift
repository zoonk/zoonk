import SwiftUI

extension ActivityRenderer {
  static let speak = ActivityRenderer(
    template: SpeakFields.template, answersOnCanvas: true,
    canvas: { _, fields in
      Text(verbatim: (fields as SpeakFields).situation)
    })
}

struct SpeakPractice: View {
  let store: LessonPlayerStore
  let state: LessonPlayerState
  let step: LessonStep
  let content: ActivityStepContent
  let fields: SpeakFields
  var reopened: String?
  var review: (() -> Void)?
  @Environment(\.lessonAudio) private var audio
  @State private var recorder = VoiceRecorder()
  @State private var clip: VoiceRecording?
  @State private var status = "preparing"
  @State private var opened = false
  @State private var saved: LessonStepResult?
  @State private var hint = 0
  @State private var isStuck = false

  private var result: LessonStepResult? { reopened == nil ? state.results[step.id] : saved }
  private var returning: Bool { reopened != nil && !opened }
  private var canPractice: Bool {
    !returning && result == nil && !busy && !recorder.isRecording && !deferred
  }
  private var busy: Bool {
    result == nil && (status == "preparing" || status == "sending" || recorder.status == .acquiring)
  }
  private var deferred: Bool { status == "deferred" }

  var body: some View {
    LessonPage(store: store) {
      VStack(alignment: .leading, spacing: 16) {
        if returning {
          Label {
            Text("Lesson complete", tableName: "Player")
          } icon: {
            Image(systemName: "checkmark")
          }.typeStyle(.lessonText)
          HStack(spacing: 12) {
            Image(systemName: deferred ? "mic.slash" : "mic").accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
              Text(verbatim: step.practice?.bridge.title ?? content.prompt).bold()
              if deferred { Text("Recording is unavailable right now.", tableName: "Player") }
            }
          }.frame(maxWidth: .infinity, alignment: .leading).padding().background(
            .muted, in: .rect(cornerRadius: Radius.lg))
          if let summary = store.lesson?.summary {
            LessonSummaryIdeas(ideas: summary.ideas.map(\.text))
          }
        } else if let result {
          Text("Your recording", tableName: "Player").typeStyle(.question)
          playback
          Text(result.markedWords(result.answerText ?? ""))
            .typeStyle(.lessonText).fontWeight(.medium)
        } else {
          VStack(alignment: .leading, spacing: 12) {
            LessonContextText(fields.situation)
            QuestionTitle(text: content.prompt).fixedSize(horizontal: false, vertical: true)
          }
          stage
          if recorder.microphoneProblem != nil {
            Text("Microphone unavailable", tableName: "Player")
          }
          if canPractice, isStuck, let hints = step.practice?.hints {
            hintLadder(hints)
          }
        }
        if status == "failed" { Text("Something went wrong. Try again.", tableName: "Player") }
      }
    }
    .bottomBar(band: band) {
      StepBackButton(label: Text("Previous screen", tableName: "Player")) {
        if let review { review() } else { store.goBack() }
      }.disabled(busy || recorder.isRecording || (!state.canGoBack && reopened == nil))
      if returning && !deferred {
        Button {
          review?()
        } label: {
          Text("Review lesson", tableName: "Player")
        }.buttonStyle(.outline)
      } else if result != nil && reopened == nil {
        PracticeRetryButton {
          clip = nil
          hint = 0
          isStuck = false
          status = "preparing"
          store.repeatPractice()
        }
      }
      BusyButton(isBusy: busy, action: press) { label }
        .keyboardShortcut(.defaultAction)
        .buttonStyle(.mainAction)
        .barMainAction()
      LessonAskButton(store: store, canOffer: false)
    }
    .lonePage()
    .onAppear { store.isSpread = false }
    // Off the way to the work, so it waits in the menu, as on every screen answered out loud.
    .lessonAnswerOption(canPractice ? .stopTalking(listenInstead: false) : nil, choose: leave)
    // The first hint offers itself once they've stopped for a while, or a take wasn't heard.
    .task(id: canPractice) {
      guard canPractice, !isStuck else { return }
      try? await Task.sleep(for: .seconds(CodeHintProgress.seconds))
      if !Task.isCancelled { isStuck = true }
    }
    .onChange(of: status) { _, status in
      if status == "noSpeech" { isStuck = true }
    }
    .task(id: state.practicingAgain) { if result == nil { await send(.prepare) } }
    .onChange(of: recorder.status == .acquiring || recorder.isRecording) {
      store.isRecordingAnswer = $1
    }
    .onDisappear {
      store.isRecordingAnswer = false
      recorder.cancel()
      audio.stop()
    }
  }

  private var label: Text {
    if returning && deferred { return Text("Close", tableName: "Player") }
    if result != nil || deferred { return Text("Continue", tableName: "Player") }
    if status == "failed" { return Text("Try again", tableName: "Player") }
    if returning { return Text("Open practice", tableName: "Player") }
    if recorder.isRecording { return Text("Stop", tableName: "Player") }
    if status == "noSpeech" { return Text("Record again", tableName: "Player") }
    return Text("Record", tableName: "Player")
  }
  private func press() {
    if result != nil || deferred {
      if let review {
        review()
      } else if result == nil {
        store.leavePractice(step.id)
      } else {
        store.continueLesson()
      }
    } else if status == "failed" {
      Task { await send(clip == nil ? .prepare : .record) }
    } else if returning {
      opened = true
    } else if recorder.isRecording {
      recorder.stop()
    } else {
      audio.stop()
      status = "ready"
      Task {
        await recorder.start { take in
          clip = take
          Task { await send(.record) }
        }
      }
    }
  }
  private func send(_ action: Components.Schemas.LessonStepCheckInput.PracticeActionPayload) async {
    status = action == .record ? "sending" : "preparing"
    guard
      let response = await store.submitPractice(
        action, stepId: step.id, reopened: reopened, clip: action == .record ? clip : nil,
        usedHelp: hint > 0)
    else {
      status = "failed"
      return
    }
    status = response.practiceStatus ?? "ready"
    if response.answerText != nil { saved = response }
  }
  private func leave() {
    if let review {
      review()
    } else if state.practicingAgain {
      store.goBack()
    } else {
      Task { await send(._defer) }
    }
  }

  /// The feedback on what they said, up from the bar.
  private var band: BarBand? {
    guard !returning, let result else { return nil }
    let said = ToolInBar.Said.feedback(result.practiceFeedback, sample: fields.sample)
    return BarBand(tone: said.tone, arrives: !state.reviewing) { ToolResult(said: said) }
  }

  @ViewBuilder private var playback: some View {
    // A result plays the take that got it, never a later one that couldn't be checked.
    let isRestored = result != nil && reopened == nil
    if let take = (isRestored ? nil : clip) ?? store.practiceTakes[step.id] {
      TakePlayback(take: take)
    }
  }

  @ViewBuilder
  private func hintLadder(_ hints: [ActivityStepContent.Practice.Hint]) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      if hint < hints.count {
        Button {
          hint += 1
        } label: {
          Label {
            Text("Hint", tableName: "Player")
          } icon: {
            Image(systemName: "lightbulb")
          }
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .controlSize(.small)
      }
      if hint > 0 { CodeHintNote(authored: hints[hint - 1].text) }
    }
  }

  /// One microphone to press, and then the learner's voice in its place.
  private var stage: some View {
    VStack(spacing: 12) {
      if deferred {
        playback
        Text("Feedback is unavailable right now.", tableName: "Player")
      } else if recorder.isRecording {
        voice
      } else {
        // The bar's button does the same, so VoiceOver reads only that one.
        Button(action: press) {
          Group {
            if status == "sending" {
              ProgressView()
            } else {
              Image(systemName: "mic").font(.system(size: 44))
            }
          }
          .foregroundStyle(Color(.foreground))
          .frame(width: Self.stageSize, height: Self.stageSize)
          .background(.boxBackground, in: .circle)
          .overlay { Circle().strokeBorder(Color(.border)) }
          .contentShape(.circle)
        }
        .buttonStyle(.plain)
        .disabled(busy)
        .accessibilityHidden(true)

        if status == "noSpeech" {
          Text("I didn’t hear anything", tableName: "Player").typeStyle(.body)
        }
      }
    }
    .frame(maxWidth: .infinity, minHeight: 192)
    .announcesStatus(
      status == "sending"
        ? String(localized: "Transcribing…", table: "Player")
        : status == "noSpeech"
          ? String(localized: "I didn’t hear anything", table: "Player") : nil
    )
    .activityPanel()
  }

  private static let stageSize: CGFloat = 128

  /// The learner's voice as it comes in, inside the time left, which empties around it.
  private var voice: some View {
    TimelineView(.periodic(from: .now, by: 0.1)) { time in
      let elapsed: Double =
        if case .recording(let start) = recorder.status { time.date.timeIntervalSince(start) } else
        { 0 }
      let left = max(0, VoiceRecorder.maxDuration - elapsed)
      ZStack {
        Circle().stroke(Color(.foreground).opacity(0.1), lineWidth: 6)
        Circle().trim(from: 0, to: left / VoiceRecorder.maxDuration)
          .stroke(Color.vizAccent, style: StrokeStyle(lineWidth: 6, lineCap: .round))
          .rotationEffect(.degrees(-90))
        LevelBars(levels: recorder.recentLevels, color: Color(.foreground))
          .frame(width: 76, height: 32)
      }
      .frame(width: Self.stageSize - 6, height: Self.stageSize - 6)
      .accessibilityElement()
      .accessibilityLabel(Text(verbatim: PlanDate.clock(seconds: Int(ceil(left)))))
      .accessibilityAddTraits(.updatesFrequently)
    }
    .frame(height: Self.stageSize)
    .sensoryFeedback(.impact(weight: .light), trigger: recorder.isRecording) { _, isLive in isLive }
  }
}
