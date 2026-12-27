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

  private var result: LessonStepResult? { reopened == nil ? state.results[step.id] : saved }
  private var returning: Bool { reopened != nil && !opened }
  private var bridge: Bool { reopened == nil && state.practiceView == .bridge }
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
          VStack(alignment: .leading, spacing: 16) {
            playback
            Text(marked(result)).typeStyle(.reading).fontWeight(.medium)
          }.frame(maxWidth: .infinity, alignment: .leading).padding().background(
            .muted, in: .rect(cornerRadius: Radius.lg))
          if let note = result.practiceFeedback {
            Text(verbatim: note.explanation).typeStyle(.lessonText).foregroundStyle(.primary)
          } else {
            Text("Example from the lesson", tableName: "Player").foregroundStyle(.mutedForeground)
            Text(verbatim: fields.sample)
          }
        } else {
          if bridge, let line = step.practice?.bridge {
            Text("In practice", tableName: "Player").foregroundStyle(.mutedForeground)
            Text(verbatim: line.title).typeStyle(.lessonText).bold()
            Text(verbatim: line.text)
          } else {
            Text(verbatim: content.prompt).typeStyle(.lessonText).bold()
            Text(verbatim: fields.situation)
          }
          VStack(spacing: 12) {
            if status == "sending" {
              ProgressView()
              Text("Transcribing…", tableName: "Player")
            } else if status == "noSpeech" {
              Capsule().fill(.mutedForeground).frame(width: 160, height: 2)
              Text("I didn’t hear anything", tableName: "Player")
            } else if deferred {
              playback
              Text("Feedback is unavailable right now.", tableName: "Player")
            } else {
              clock
            }
          }.frame(maxWidth: .infinity, minHeight: 240).background(
            .muted, in: .rect(cornerRadius: Radius.lg))
          if recorder.microphoneProblem != nil {
            Text("Microphone unavailable", tableName: "Player")
          }
          if !bridge && !busy && !recorder.isRecording && !deferred,
            let hints = step.practice?.hints
          {
            if hint > 0 { Text(verbatim: hints[hint - 1].text) }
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
          }
        }
        if status == "failed" { Text("Something went wrong. Try again.", tableName: "Player") }
      }
    }
    .bottomBar {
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
          status = "preparing"
          store.repeatPractice()
        }
      } else if !bridge && !returning && result == nil && !busy && !recorder.isRecording
        && !deferred
      {
        Button {
          if let review {
            review()
          } else if state.practicingAgain {
            store.goBack()
          } else {
            Task { await send(._defer) }
          }
        } label: {
          Text("Not now", tableName: "Player")
        }.buttonStyle(.outline)
      }
      BusyButton(isBusy: busy, action: press) { label }
        .keyboardShortcut(.defaultAction)
        .buttonStyle(.mainAction)
        .barMainAction()
      LessonAskButton(store: store, canOffer: false)
    }
    .lonePage()
    .onAppear { store.isSpread = false }
    .task(id: state.practicingAgain) { if result == nil { await send(.prepare) } }
    .onDisappear {
      recorder.cancel()
      audio.stop()
    }
  }

  private var label: Text {
    if returning && deferred { return Text("Close", tableName: "Player") }
    if result != nil || deferred { return Text("Continue", tableName: "Player") }
    if status == "failed" { return Text("Try again", tableName: "Player") }
    if returning { return Text("Open practice", tableName: "Player") }
    if bridge { return Text("Start", tableName: "Player") }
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
    } else if bridge {
      store.continueLesson()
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
  private func marked(_ result: LessonStepResult) -> AttributedString {
    var line = AttributedString(result.answerText ?? "")
    if let quote = result.practiceFeedback?.quote, let range = line.range(of: quote) {
      line[range].underlineStyle = .single
    }
    return line
  }
  @ViewBuilder private var playback: some View {
    // A result plays the take that got it, never a later one that couldn't be checked.
    let isRestored = result != nil && reopened == nil
    if let take = (isRestored ? nil : clip) ?? store.practiceTakes[step.id] {
      TakePlayback(take: take)
    }
  }
  private var clock: some View {
    TimelineView(.periodic(from: .now, by: 0.25)) { time in
      let elapsed: Double =
        if case .recording(let start) = recorder.status { time.date.timeIntervalSince(start) } else
        { 0 }
      let left = max(0, VoiceRecorder.maxDuration - elapsed)
      ZStack {
        Circle().stroke(.quaternary, lineWidth: 5)
        Circle().trim(from: 0, to: left / VoiceRecorder.maxDuration).stroke(
          recorder.isRecording ? Color.teal : Color.secondary, lineWidth: 4
        ).rotationEffect(.degrees(-90))
        VStack {
          if recorder.isRecording { RecordCue(recorder: recorder, prompt: nil) }
          Text(verbatim: PlanDate.clock(seconds: Int(ceil(left))))
            .monospacedDigit().font(.title)
        }.padding()
      }.frame(width: 168, height: 168)
    }
  }
}
