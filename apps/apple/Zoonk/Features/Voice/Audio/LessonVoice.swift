import SwiftUI

/// A clip that has to be voiced plays only on the learner's tap.
extension LessonAudio {
  static func voice(_ voice: VoiceServices) -> LessonAudio {
    LessonAudio(
      play: { url, rate, autoplay, owner in
        await voice.player.play(.recording(url), rate: rate, owner: owner, autoplay: autoplay)
      },
      speak: { text, language, recording, rate, owner in
        await voice.player.play(
          .word(text, recording: recording, language: language), rate: rate, owner: owner,
          fallback: recording == nil ? nil : (text, language))
      },
      playTake: { data, milliseconds, owner in
        try await voice.player.playTake(data, milliseconds: milliseconds, owner: owner)
      },
      stop: { owner in voice.player.stop(owner: owner) })
  }
}

extension SpokenAnswerRecording {
  static let voice = SpokenAnswerRecording { context in
    AnyView(SpokenStepRecorder(context: context))
  }
}

private struct SpokenStepRecorder: View {
  @Environment(VoiceServices.self) private var voice
  let context: SpokenAnswerContext
  @State private var held: (audio: Data, target: SpokenMistakeTarget)?

  var body: some View {
    if !context.isLocked {
      VoiceAnswerRecorder<Components.Schemas.SpokenAnswerGrade>(
        grade: { voice, recording in
          guard await context.waitForRun() else { return .failed }
          if let target = context.mistake, held?.audio != recording.audio {
            held = (
              recording.audio,
              SpokenMistakeTarget(
                mistakeId: target.mistakeId,
                attemptId: UUID().uuidString.lowercased(), goalId: target.goalId,
                blockId: target.blockId, mockId: target.mockId, answerIds: target.answerIds,
                questionStartedAt: target.questionStartedAt,
                practiceDurationMs: Int(Date.now.timeIntervalSince(target.questionStartedAt) * 1000)
              )
            )
          }
          return await voice.gradeSpokenStep(
            stepId: context.stepId, studySessionId: context.studySessionId(), recording: recording,
            mistake: held?.target)
        },
        onGraded: { grade, recording in
          if let practice = grade.practice { context.onPracticeGraded?(practice.value1) }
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
          text: $0.text, audioUrl: $0.audioUrl, respelling: $0.respelling, tip: $0.tip,
          takeClip: $0.takeClip.flatMap {
            let clip = $0.value1
            return clip.startMs >= 0 && clip.startMs < clip.endMs ? clip.startMs..<clip.endMs : nil
          })
      })
  }
}
