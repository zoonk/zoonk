import SwiftUI

extension SpokenAnswerRecording {
  static let voice = SpokenAnswerRecording { context in
    AnyView(SpokenStepRecorder(context: context))
  }
}

/// The missed screen a spoken answer fixes, for the practice around its question.
struct SpokenMistake {
  let target: SpokenMistakeTarget
  let onGraded: @MainActor (Components.Schemas.MistakePracticeFeedback) -> Void
}

extension EnvironmentValues {
  @Entry var spokenMistake: SpokenMistake?
  /// The lesson being played, whose study session its spoken answers count for once its run started.
  @Entry var lessonVisit: LearnerLessonVisit?
}

private struct SpokenStepRecorder: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.spokenMistake) private var mistake
  @Environment(\.lessonVisit) private var lessonVisit
  let context: SpokenAnswerContext
  @State private var held: (audio: Data, target: SpokenMistakeTarget)?

  var body: some View {
    if !context.isLocked {
      VoiceAnswerRecorder<Components.Schemas.SpokenAnswerGrade>(
        grade: { recording in
          guard await context.waitForRun() else { return .failed }
          if var target = mistake?.target, held?.audio != recording.audio {
            target.attemptId = UUID().uuidString.lowercased()
            target.practiceDurationMs = Int(
              Date.now.timeIntervalSince(target.questionStartedAt) * 1000)
            held = (recording.audio, target)
          }
          return await voice.gradeSpokenStep(
            stepId: context.stepId, studySessionId: lessonVisit?.studySessionID,
            recording: recording, openedRunId: context.openedRunId(), usedHelp: context.usedHelp,
            mistake: held?.target)
        },
        onGraded: { grade, recording in
          if let practice = grade.practice { mistake?.onGraded(practice.value1) }
          context.onGraded(
            SpokenAnswerVerdict(
              grade, dispute: voice.spokenTakeDispute(id: grade.disputeId, audio: recording.audio)))
        },
        onCheckingChanged: context.onCheckingChanged)
    }
  }
}

extension SpokenAnswerVerdict {
  init(_ grade: Components.Schemas.SpokenAnswerGrade, dispute: SpokenTakeDispute? = nil) {
    self.init(
      isCorrect: grade.isCorrect, score: grade.score, transcript: grade.transcript,
      feedback: grade.explanation, heard: SpokenHeard(grade), checked: grade.checked != false,
      attemptId: grade.attemptId, dispute: dispute)
  }
}

extension SpokenHeard {
  init(_ grade: Components.Schemas.SpokenAnswerGrade) {
    self.init(
      words: grade.words.map {
        Word(
          text: $0.text, status: Word.Status(rawValue: $0.status.rawValue) ?? .missed,
          heard: $0.heard)
      },
      wordsToPractice: grade.wordsToPractice.map {
        PracticeWord(
          text: $0.text, audioUrl: $0.audioUrl, respelling: $0.respelling,
          romanization: $0.romanization, tip: $0.tip,
          takeClip: $0.takeClip.flatMap {
            let clip = $0.value1
            return clip.startMs >= 0 && clip.startMs < clip.endMs ? clip.startMs..<clip.endMs : nil
          })
      },
      transcriptRomanization: grade.transcriptRomanization)
  }
}

struct SpokenMistakeTarget: Sendable {
  let mistakeId: String
  var attemptId: String
  let run: MistakeRun
  let onStale: @MainActor @Sendable () -> Void
  let questionStartedAt: Date
  var practiceDurationMs: Int? = nil
}
