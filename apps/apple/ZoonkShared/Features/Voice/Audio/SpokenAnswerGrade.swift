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
