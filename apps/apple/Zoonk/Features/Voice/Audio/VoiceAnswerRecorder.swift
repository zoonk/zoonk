import SwiftUI

/// Records an answer from the screen's bottom bar: Record is the bar's main action and the line
/// about it (`RecordNote`) sits right over it, so the step draws only a limit here.
struct VoiceAnswerRecorder<Grade: Sendable>: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(RecordInBar.self) private var bar: RecordInBar?
  @State private var recorder = VoiceRecorder()
  @State private var checking = false
  @State private var isSlow = false
  @State private var grading: Task<Void, Never>?
  @State private var issue: Issue?
  @State private var failedTake: VoiceRecording?
  // Ask for a retake once per screen; grade later takes as heard.
  @State private var sendsStartup = true

  let grade: @MainActor (VoiceServices, VoiceRecording) async -> GradeOutcome<Grade>
  /// With the take it graded, whose audio a dispute may send.
  let onGraded: @MainActor (Grade, VoiceRecording) -> Void
  var onCheckingChanged: ((Bool) -> Void)?

  private enum Issue: Equatable {
    case noSpeech
    case missedStart
    case failed
    case limit(HelpLimit)
  }

  var body: some View {
    VStack(alignment: .leading) {
      if case .limit(let limit) = issue, !recorder.isRecording {
        LimitNotice(limit: limit)
      }
    }
    // Record stays when the microphone is off, so it works once the learner turns it on.
    .recordsInBar(bar, recorder: recorder, isChecking: checking, note: note) {
      Task { await record() }
    }
    .onChange(of: failedTake?.attemptId, initial: true) { _, _ in
      bar?.resend = failedTake.map { take in
        { grading = Task { await check(take) } }
      }
    }
    .announcesStatus(announcement)
    .onChange(of: checking) { _, value in onCheckingChanged?(value) }
    .onDisappear {
      recorder.cancel()
      grading?.cancel()
    }
    .slowCheck(checking, isSlow: $isSlow)
  }

  private var note: RecordNote? {
    if recorder.isDenied {
      return .microphoneOff(
        String(
          localized: "Allow the microphone in Settings, then press Record.",
          table: "Voice",
          comment:
            "The learner refused the microphone for the app. “Record” is the label of the button that starts the recording."
        ))
    }

    if recorder.status == .acquiring || recorder.isRecording {
      return nil
    }

    if recorder.isUnavailable {
      return .microphoneUnavailable
    }

    if checking {
      return isSlow ? .slow : nil
    }

    switch issue {
    case .noSpeech: return .noSpeech
    case .missedStart: return .missedStart
    case .failed: return .failed
    case .limit, nil: return nil
    }
  }

  /// Silent while recording: VoiceOver's speech would end up in the take.
  private var announcement: String? {
    guard !recorder.isRecording, case .limit(let limit) = issue else {
      return nil
    }

    return limit.words().said
  }

  private func record() async {
    issue = nil
    failedTake = nil
    voice.player.stopAny()

    await recorder.start { recording in
      var recording = recording

      if !sendsStartup {
        recording.micStartupMs = nil
      }

      grading = Task { await check(recording) }
    }
  }

  private func check(_ recording: VoiceRecording) async {
    guard !checking else { return }
    failedTake = nil
    issue = nil
    checking = true
    defer { checking = false }

    switch await grade(voice, recording) {
    case .graded(let value):
      onGraded(value, recording)
    case .noSpeech:
      issue = .noSpeech
    case .missedStart:
      issue = .missedStart
      sendsStartup = false
    case .limit(let limit):
      issue = .limit(limit)
    case .failed:
      issue = .failed
      failedTake = recording
    case .obsolete:
      break
    }
  }
}

extension VoiceServices {
  func gradeSpokenStep(
    stepId: String,
    studySessionId: String?,
    recording: VoiceRecording,
    openedRunId: String? = nil,
    usedHelp: Bool? = nil,
    mistake: SpokenMistakeTarget? = nil,
    blockId: String? = nil,
    onNotFound: (@MainActor () -> Void)? = nil
  ) async -> GradeOutcome<Components.Schemas.SpokenAnswerGrade> {
    await grade(
      invalidating: [.learnerModel, .userProgress, .userSession],
      onNotFound: mistake?.onStale ?? onNotFound
    ) { [api] token in
      try await api.answerSpokenStep(
        stepId: stepId, studySessionId: studySessionId, recording: recording, token: token,
        openedRunId: openedRunId, usedHelp: usedHelp, mistake: mistake, blockId: blockId)
    }
  }
}
