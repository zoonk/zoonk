import Foundation
import Observation

/// Mirrors main's `usePronunciationRound`. The round is counted once, at the end, and only when a
/// sentence was said. It keeps the sentences it started with, even if grading changes what's due.
@MainActor
@Observable
final class PronunciationRound {
  typealias Sentence = Components.Schemas.PronunciationReviewSentence
  typealias Grade = Components.Schemas.PronunciationAnswerGrade
  typealias Result = Components.Schemas.PronunciationRoundResult

  enum Notice: Equatable {
    case failed
    case noSpeech
    case missedStart
    case limit(HelpLimit)
  }

  enum SentenceState: Equatable {
    case ready(Notice?)
    case graded(Grade)
  }

  enum Step: Equatable {
    case sentence(index: Int, state: SentenceState)
    /// The round's end: what it earned, or nil when nothing was said.
    case result(Result?)
  }

  enum Outcome: Equatable {
    case right
    case wrong
    case skipped
  }

  /// Main's `GradeNote`: the first time the word wasn't heard right decides the line under the
  /// sentence.
  enum Verdict: Equatable {
    case right
    case heard(String)
    case notHeard
  }

  struct Actions {
    let answer:
      @MainActor (_ reviewId: String, _ roundId: String, VoiceRecording) async -> GradeOutcome<
        Grade
      >
    let finish: @MainActor (_ roundId: String) async -> MutationResult<Result>
  }

  let sentences: [Sentence]
  let roundId = UUID().uuidString.lowercased()
  private(set) var step: Step
  private(set) var outcomes: [Int: Outcome] = [:]
  private(set) var isPending = false
  private(set) var finishFailures = 0
  @ObservationIgnored private var answered = 0
  /// As the lesson: after a missed start, every later take of that sentence is graded as heard.
  @ObservationIgnored private var missedStartAt: Int?
  @ObservationIgnored private let actions: Actions

  init(sentences: [Sentence], actions: Actions) {
    self.sentences = sentences
    self.actions = actions
    step = sentences.isEmpty ? .result(nil) : .sentence(index: 0, state: .ready(nil))
  }

  var index: Int {
    if case .sentence(let index, _) = step {
      return index
    }

    return sentences.count
  }

  var current: Sentence? {
    sentences.indices.contains(index) ? sentences[index] : nil
  }

  var isLast: Bool {
    index + 1 == sentences.count
  }

  func record(_ recording: VoiceRecording) async {
    guard case .sentence(let index, _) = step, let sentence = current else {
      return
    }

    var recording = recording

    if missedStartAt == index {
      recording.micStartupMs = nil
    }

    isPending = true
    defer { isPending = false }

    switch await actions.answer(sentence.id, roundId, recording) {
    case .graded(let grade):
      answered += 1
      outcomes[index] = grade.isCorrect ? .right : .wrong
      step = .sentence(index: index, state: .graded(grade))
    case .noSpeech:
      step = .sentence(index: index, state: .ready(.noSpeech))
    case .missedStart:
      missedStartAt = index
      step = .sentence(index: index, state: .ready(.missedStart))
    case .limit(let limit):
      step = .sentence(index: index, state: .ready(.limit(limit)))
    case .failed:
      step = .sentence(index: index, state: .ready(.failed))
    case .obsolete:
      break
    }
  }

  func tryAgain() {
    guard case .sentence(let index, _) = step else {
      return
    }

    outcomes[index] = nil
    step = .sentence(index: index, state: .ready(nil))
  }

  /// A sentence left without a grade was skipped.
  func next() async {
    guard case .sentence(let index, _) = step else {
      return
    }

    if outcomes[index] == nil {
      outcomes[index] = .skipped
    }

    if index + 1 < sentences.count {
      step = .sentence(index: index + 1, state: .ready(nil))
      return
    }

    await finish()
  }

  func finish() async {
    guard answered > 0 else {
      step = .result(nil)
      return
    }

    isPending = true
    defer { isPending = false }

    switch await actions.finish(roundId) {
    case .done(let result):
      finishFailures = 0
      step = .result(result)
    case .failed:
      finishFailures += 1
    case .obsolete:
      break
    }
  }
}

extension PronunciationRound.Sentence {
  /// The pieces joined: the sentence exactly.
  var text: String {
    pieces.map(\.text).joined()
  }
}

extension PronunciationRound.Grade {
  var verdict: PronunciationRound.Verdict {
    guard let miss = pieces.first(where: { $0.status != nil && $0.status != .correct }) else {
      return .right
    }

    return miss.heard.map(PronunciationRound.Verdict.heard) ?? .notHeard
  }
}
