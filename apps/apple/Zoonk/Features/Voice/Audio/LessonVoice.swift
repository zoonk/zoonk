import SwiftUI

extension LessonAudio {
  static func voice(_ voice: VoiceServices) -> LessonAudio {
    LessonAudio(
      play: { url, rate, autoplay, owner in
        await voice.player.play(.recording(url), rate: rate, owner: owner, autoplay: autoplay)
        if case .failed = voice.player.state(for: owner) { return .failed }
        return .ended
      },
      speak: { text, language, recording, rate, autoplay, owner in
        await voice.player.play(
          .word(text, recording: recording, language: language), rate: rate, owner: owner,
          fallback: recording == nil ? nil : (text, language), autoplay: autoplay)
      },
      playTake: { data, milliseconds, owner in
        try await voice.player.playTake(data, milliseconds: milliseconds, owner: owner)
      },
      stop: { owner in voice.player.stop(owner: owner) },
      state: { owner in voice.player.state(for: owner) })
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
          if var target = context.mistake, held?.audio != recording.audio {
            target.attemptId = UUID().uuidString.lowercased()
            target.practiceDurationMs = Int(
              Date.now.timeIntervalSince(target.questionStartedAt) * 1000)
            held = (recording.audio, target)
          }
          return await voice.gradeSpokenStep(
            stepId: context.stepId, studySessionId: context.studySessionId(), recording: recording,
            openedRunId: context.openedRunId(), usedHelp: context.usedHelp, mistake: held?.target)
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
