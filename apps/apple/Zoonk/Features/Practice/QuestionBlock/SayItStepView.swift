import Observation
import SwiftUI

/// A spoken check refused for its help limit turns the say-it into its listening version.
@MainActor
@Observable
final class SayItRefusal {
  var refused = false
  var audio: Data?
}

extension SayItStepView {
  /// Main's `useCanSayIt`: this device can answer a say-it today, out loud or on its listening
  /// version.
  static func canSayIt(canRecord: Bool, choices: LessonTodayChoices = .standard) -> Bool {
    !choices.isChosenToday(.cantListen) || (canRecord && !choices.isChosenToday(.cantTalk))
  }
}

/// Main's `SayItStep`: a practice or review block's sentence to say out loud, on the lesson's own
/// speaking screen. It becomes the screen's listening version when the learner can't talk today,
/// has no microphone, or a spoken answer's check is refused for its help limit.
struct SayItStepView: View {
  let sayIt: StudySayIt
  let sessionId: String
  let blockId: String
  let segments: [TaskSegment]
  let index: Int
  /// The learner can now neither talk nor listen: the block reads again with the questions the
  /// say-it replaces.
  let onCantAnswer: () -> Void
  /// Answered elsewhere, or its block isn't open: the block reads again.
  let onRefresh: () -> Void
  let onDone: (_ isCorrect: Bool) -> Void

  @Environment(PracticeStore.self) private var practice
  @Environment(\.lessonAudio) private var audio
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(\.spokenAnswerRecording) private var recording
  @State private var state: LessonPlayerState
  @State private var work = ActivityWork()
  @State private var prompt = LessonPromptAudio()
  @State private var soundOwner = UUID().uuidString
  @State private var cantTalk = LessonTodayChoices.standard.isChosenToday(.cantTalk)
  @State private var cantListen = LessonTodayChoices.standard.isChosenToday(.cantListen)
  @State private var refusal = SayItRefusal()
  @State private var attemptId = UUID().uuidString.lowercased()
  @State private var sent: LessonAnswer?
  @State private var sentDuration: Int?
  @State private var speechChecking = false
  /// Record takes Check's place in the bar, as in the lesson.
  @State private var recordInBar = RecordInBar()
  @State private var showsSaveReport = false
  @State private var failures = 0
  @State private var openedAt = Date.now
  @State private var shownAt = Date.now

  init(
    sayIt: StudySayIt, sessionId: String, blockId: String, segments: [TaskSegment], index: Int,
    onCantAnswer: @escaping () -> Void, onRefresh: @escaping () -> Void,
    onDone: @escaping (_ isCorrect: Bool) -> Void
  ) {
    self.sayIt = sayIt
    self.sessionId = sessionId
    self.blockId = blockId
    self.segments = segments
    self.index = index
    self.onCantAnswer = onCantAnswer
    self.onRefresh = onRefresh
    self.onDone = onDone
    _state = State(
      initialValue: LessonPlayerState(lessonId: sayIt.lesson.lessonId, steps: [sayIt.lesson.step]))
  }

  private var step: LessonStep { sayIt.lesson.step }

  private var canSpeak: Bool { recording.input != nil && !refusal.refused }

  private var mode: SpokenAnswerMode? {
    step.spokenAnswerMode(
      canSpeak: canSpeak, cantTalk: cantTalk, cantListen: cantListen,
      answer: state.currentAnswer,
      heard: state.currentResult?.heard)
  }

  private var reason: SayItListeningReason {
    if refusal.refused {
      return .helpRefused
    }

    return cantTalk ? .cantTalk : .noMicrophone
  }

  /// Out loud, a recording goes to the spoken check bound to this block; refused, there's nothing
  /// to record and the screen is its listening version.
  private var sayItRecording: SpokenAnswerRecording {
    guard canSpeak else {
      return .typed
    }

    let (sessionId, blockId, refusal) = (sessionId, blockId, refusal)

    return SpokenAnswerRecording { context in
      AnyView(
        SayItRecorder(context: context, sessionId: sessionId, blockId: blockId, refusal: refusal))
    }
  }

  private var context: LessonStepContext {
    LessonStepContext(
      lessonId: sayIt.lesson.lessonId, answer: state.currentAnswer, result: state.currentResult,
      isLocked: state.phase != .playing, waitsForPicture: false,
      select: { state.select($0, for: step.id) }, resolveSpoken: resolveSpoken,
      check: canCheck ? check : nil,
      complete: { answer in
        state.select(answer, for: step.id)
        check()
      })
  }

  private var canCheck: Bool {
    !speechChecking && state.phase == .playing && mode == .listen
      && step.canCheck(state.currentAnswer, openedAt: openedAt)
  }

  private var announcement: String? {
    guard let shown = ShownVerdict(state) else { return nil }
    return LessonBarVerdict.announcement(
      shown, language: nil, answersOnCanvas: shown.answersOnCanvas(activityRenderers),
      comesBack: false)
  }

  private var band: BarBand? {
    guard let shown = ShownVerdict(state) else { return nil }

    return BarBand(tone: shown.verdict.tone, arrives: true) {
      LessonBarVerdict(shown: shown, language: nil, save: nil, explain: nil)
    }
  }

  private var sounds: LessonAudio {
    audio.owned(by: soundOwner)
  }

  private var shownPrompt: URL? {
    step.shownPromptAudio(spokenMode: mode, cantListen: cantListen)
  }

  var body: some View {
    let promptURL = shownPrompt

    PracticeTaskLayout(
      reading: step.reading, segments: segments, index: index, note: recordInBar.note, band: band,
      fillsHeight: step.hasWordBank(answer: state.currentAnswer, spokenMode: mode)
    ) {
      content(.screen)
    } response: {
      content(.turn)

      if case .spokenAnswer(let content, _) = step.content, let heard = state.currentResult?.heard {
        LessonSpokenWordsView(
          heard: heard, language: content.language, transcript: state.currentResult?.answerText,
          take: refusal.audio)
      }
    } actions: {
      if state.currentResult == nil, state.phase == .playing, failures > 0 {
        PracticeSaveError(
          failures: failures, onReport: { showsSaveReport = true },
          retry: { Task { await send(retry: true) } })
      }

      actionRow(promptURL: promptURL)
    }
    .practiceFlow(destination)
    .environment(work)
    .environment(recordInBar)
    .environment(prompt)
    .environment(\.lessonAudio, sounds)
    .environment(\.spokenAnswerRecording, sayItRecording)
    .announcesStatus(announcement)
    .answerSounds(
      answer: state.currentAnswer,
      verdict: state.countedVerdict(step.id).map(SoundCue.verdict)
    )
    .feedbackSheet(
      isPresented: $showsSaveReport,
      context: FeedbackContext(screen: "question-block", reportType: .saveFailure), isReport: true
    )
    .trackQuestionTime($shownAt)
    .onChange(of: cantTalk) { _, value in
      LessonTodayChoices.standard.setChosenToday(.cantTalk, value)
    }
    .onChange(of: cantListen) { _, value in
      LessonTodayChoices.standard.setChosenToday(.cantListen, value)
    }
    .onChange(of: mode == .cantAnswer, initial: true) { _, cantAnswer in
      if cantAnswer { onCantAnswer() }
    }
    .onChange(of: promptURL, initial: true) { _, url in
      prompt.enter(prompt: url, audio: sounds)
    }
    .onDisappear {
      sounds.stop()
      refusal.audio = nil
    }
  }

  private var destination: PracticeFocus? {
    if state.currentResult != nil { return .next }
    if state.phase == .checking { return .check }
    return failures > 0 ? .retry : nil
  }

  private func actionRow(promptURL: URL?) -> some View {
    PracticeActionRow {
      if let promptURL {
        LessonAudioButton(url: promptURL, style: .bar)
      }

      if let result = state.currentResult {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Continue", table: "Practice", comment: "Moves on after a grade.")
        ) {
          onDone(result.isCorrect)
        }
        .practiceFocus(.next)
      } else if mode == .speak, let record = recordInBar.button, !speechChecking {
        recordInBar.resendButton
        record
          .practiceMainAction()
      } else {
        PracticeMainButton(
          title: LocalizedStringResource(
            "Check", table: "Practice", comment: "Sends the answer to be graded."),
          isBusy: state.phase == .checking || speechChecking,
          isDisabled: !canCheck
        ) {
          check()
        }
        .practiceFocus(.check)
      }
    }
  }

  private func content(_ part: LessonStepPart) -> some View {
    LessonQuestionStepView(
      step: step, context: context, part: part,
      cantTalk: $cantTalk, cantListen: $cantListen,
      studySessionId: { [sessionId] in sessionId },
      onCheckingChanged: { busy in speechChecking = busy })
  }

  /// A spoken answer's grade, shown as the lesson shows it.
  private func resolveSpoken(_ verdict: SpokenAnswerVerdict) {
    var result = LessonStepResult(
      isCorrect: verdict.isCorrect, answerText: verdict.transcript, correctAnswer: nil,
      feedback: verdict.feedback)
    result.score = verdict.score
    result.heard = verdict.heard
    result.checked = verdict.checked

    if case .spokenAnswer(let content, _) = step.content, !verdict.isCorrect, verdict.checked {
      result.correctAnswer = content.targetText
    }

    state.showReplayResult(step.id, result: result)
  }

  private func check() { Task { await send() } }

  /// The listening version's answer, the say-it's one answer.
  private func send(retry: Bool = false) async {
    guard !speechChecking, state.phase == .playing, retry || canCheck,
      let answer = retry ? sent : state.currentAnswer
    else { return }

    if sentDuration != nil, sent != answer {
      attemptId = UUID().uuidString.lowercased()
      sentDuration = nil
    }

    sent = answer
    if sentDuration == nil { sentDuration = Int(Date.now.timeIntervalSince(shownAt) * 1000) }
    state.startReplayChecking()

    let (sessionId, blockId, stepId, attemptId, duration, reason) = (
      sessionId, blockId, step.id, attemptId, sentDuration ?? 0, reason
    )

    switch await practice.write(
      .answered,
      { identity in
        try await practice.api.answerSayIt(
          token: identity.bearerToken, sessionId: sessionId, blockId: blockId, stepId: stepId,
          answer: answer, attemptId: attemptId, durationMs: duration, reason: reason)
      })
    {
    case .done(.answered(let result)):
      failures = 0
      state.showReplayResult(step.id, result: result)
    case .done(.alreadyAnswered), .done(.blockNotActive):
      onRefresh()
    case .failed, .refused:
      failures += 1
      state.failChecking()
    case .obsolete:
      break
    }
  }
}

/// Records the say-it and sends it to the spoken check bound to its block. A refusal for the help
/// limit turns the screen into its listening version instead of saying so.
private struct SayItRecorder: View {
  let context: SpokenAnswerContext
  let sessionId: String
  let blockId: String
  let refusal: SayItRefusal

  var body: some View {
    if !context.isLocked {
      VoiceAnswerRecorder<Components.Schemas.SpokenAnswerGrade>(
        grade: { voice, recording in
          let outcome = await voice.gradeSpokenStep(
            stepId: context.stepId, studySessionId: sessionId, recording: recording,
            sayItBlockId: blockId)

          if case .limit = outcome {
            refusal.refused = true
            return .obsolete
          }

          return outcome
        },
        onGraded: { grade, recording in
          guard !Task.isCancelled else { return }
          let verdict = SpokenAnswerVerdict(grade)
          refusal.audio =
            verdict.heard.wordsToPractice.contains { $0.takeClip != nil } ? recording.audio : nil
          context.onGraded(verdict)
        },
        onCheckingChanged: context.onCheckingChanged)
    }
  }
}
