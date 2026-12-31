import Observation
import SwiftUI

/// Main's `BlockScreen`: a block's question played on a lesson's own screen, which brings back words
/// the learner was taught. Its answer is the question's one answer.
struct BlockScreenView: View {
  let lesson: LessonReplay
  let itemId: String
  let sessionId: String
  let blockId: String
  let segments: [TaskSegment]
  let index: Int
  /// Answered elsewhere, or its block isn't open: the block reads again.
  let onRefresh: @MainActor @Sendable () -> Void
  /// Its verdict is in, so the question's segment takes its color: none for a blank one.
  let onAnswered: (_ mark: PracticeAnsweredMark) -> Void
  /// The learner can neither say nor hear what it asks today, so its question is asked as it is.
  let onUnplayable: () -> Void
  let onDone: () -> Void

  @Environment(PracticeStore.self) private var practice
  @Environment(\.spokenAnswerRecording) private var recording
  @State private var state: LessonPlayerState
  @State private var work = ActivityWork()
  @State private var takes = BlockTakes()
  @State private var sent: LessonAnswer?
  @State private var sentDuration: Int?
  @State private var speechChecking = false
  @State private var failures = 0
  @State private var shownAt = Date.now

  init(
    lesson: LessonReplay, itemId: String, sessionId: String, blockId: String,
    segments: [TaskSegment], index: Int, onRefresh: @escaping @MainActor @Sendable () -> Void,
    onAnswered: @escaping (_ mark: PracticeAnsweredMark) -> Void,
    onUnplayable: @escaping () -> Void,
    onDone: @escaping () -> Void
  ) {
    self.lesson = lesson
    self.itemId = itemId
    self.sessionId = sessionId
    self.blockId = blockId
    self.segments = segments
    self.index = index
    self.onRefresh = onRefresh
    self.onAnswered = onAnswered
    self.onUnplayable = onUnplayable
    self.onDone = onDone
    _state = State(
      initialValue: LessonPlayerState(lessonId: lesson.lessonId, steps: [lesson.step]))
  }

  /// A take goes to the spoken check bound to this block. Once that's refused, there's nothing to
  /// record, and the screen is the version that needs no check.
  private var blockRecording: SpokenAnswerRecording {
    guard recording.input != nil, !takes.areRefused else { return .typed }

    let (sessionId, blockId, takes, onRefresh) = (sessionId, blockId, takes, onRefresh)
    return SpokenAnswerRecording { context in
      AnyView(
        BlockTakeRecorder(
          context: context, sessionId: sessionId, blockId: blockId, takes: takes,
          onStale: onRefresh))
    }
  }

  var body: some View {
    LessonPracticeStep(
      lesson: lesson, state: $state, work: work, segments: segments, index: index,
      sending: .init(
        failures: failures, isDone: state.currentResult != nil, take: takes.audio,
        retry: { Task { await send(sent) } }),
      screen: "question-block", speechChecking: $speechChecking,
      onUnplayable: onUnplayable,
      resolveSpoken: { verdict in
        show(LessonStepResult(verdict, on: lesson.step))
      },
      check: { Task { await send(state.currentAnswer) } },
      next: onDone
    )
    .environment(\.spokenAnswerRecording, blockRecording)
    .trackQuestionTime($shownAt)
  }

  private func show(_ result: LessonStepResult) {
    state.showReplayResult(lesson.step.id, result: result)
    onAnswered(PracticeAnsweredMark(blank: !result.checked, isCorrect: result.isCorrect))
  }

  private func send(_ answer: LessonAnswer?) async {
    guard !speechChecking, state.phase == .playing, let answer else { return }

    // Sent again unchanged, it keeps the time it first took.
    if sent != answer { sentDuration = nil }
    let durationMs = sentDuration ?? Int(Date.now.timeIntervalSince(shownAt) * 1000)
    sent = answer
    sentDuration = durationMs
    state.startReplayChecking()

    let (sessionId, blockId, itemId) = (sessionId, blockId, itemId)
    let usedHelp = state.helped.contains(lesson.step.id)

    switch await practice.write(
      .answered,
      { identity in
        try await practice.api.answerBlockScreen(
          token: identity.bearerToken, sessionId: sessionId, blockId: blockId, itemId: itemId,
          answer: answer, durationMs: durationMs, usedHelp: usedHelp)
      })
    {
    case .done(.answered(var result)):
      failures = 0
      result.answerText = answer.text
      show(result)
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

@MainActor
@Observable
private final class BlockTakes {
  /// Past the help limit, or without an account to keep one.
  var areRefused = false
  /// The graded take, kept while its missed words can be played from it.
  var audio: Data?
}

/// A block's take is never held for a dispute: its verdict counts when it's given.
private struct BlockTakeRecorder: View {
  @Environment(VoiceServices.self) private var voice
  let context: SpokenAnswerContext
  let sessionId: String
  let blockId: String
  let takes: BlockTakes
  let onStale: @MainActor @Sendable () -> Void

  var body: some View {
    if !context.isLocked {
      VoiceAnswerRecorder<Components.Schemas.SpokenAnswerGrade>(
        grade: { recording in
          let outcome = await voice.gradeSpokenStep(
            stepId: context.stepId, studySessionId: sessionId, recording: recording,
            usedHelp: context.usedHelp, blockId: blockId, onNotFound: onStale)

          guard case .limit(let limit) = outcome else { return outcome }

          // A take still being graded asks for a short break: the same one is sent again.
          if limit.isShortBreak { return .failed }

          takes.areRefused = true
          return .obsolete
        },
        onGraded: { grade, recording in
          guard !Task.isCancelled else { return }
          let verdict = SpokenAnswerVerdict(grade)
          takes.audio =
            verdict.heard.wordsToPractice.contains { $0.takeClip != nil } ? recording.audio : nil
          context.onGraded(verdict)
        },
        onCheckingChanged: context.onCheckingChanged)
    }
  }
}
