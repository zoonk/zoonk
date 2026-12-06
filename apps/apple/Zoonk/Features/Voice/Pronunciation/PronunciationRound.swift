import Foundation
import Observation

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
    /// The round's end: what it earned, or nil when no sentence was due.
    case result(Result?)
  }

  enum Outcome: Equatable {
    case right
    case wrong
    case skipped
    /// "I said it right" took the take back.
    case notCounted
  }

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
    let disputes: SpokenTakeDispute.Requests
  }

  let sentences: [Sentence]
  let roundId = UUID().uuidString.lowercased()
  private(set) var step: Step
  private(set) var outcomes: [Int: Outcome] = [:]
  private(set) var isPending = false
  private(set) var finishFailures = 0
  /// The round ended with nothing that counts, so it has no result: its screen closes.
  private(set) var isClosed = false
  /// The graded take in view, when "I said it right" can take it back.
  private(set) var dispute: SpokenTakeDispute?
  /// Takes that count, which the round's end needs at least one of.
  private var answered = 0
  @ObservationIgnored private var disputes: [SpokenTakeDispute] = []
  /// The take each sentence's mark came from, when that take can be disputed.
  @ObservationIgnored private var markedTakes: [Int: String] = [:]
  /// As in lessons, a sentence asks for a retake after a missed start only once.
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

  /// Nothing said so far counts, so the round's end has no result to show.
  var countsNothing: Bool {
    answered == 0
  }

  func record(_ recording: VoiceRecording) async {
    guard !isPending, !isClosed, case .sentence(let index, _) = step, let sentence = current else {
      return
    }

    var recording = recording

    if missedStartAt == index {
      recording.micStartupMs = nil
    }

    isPending = true
    defer { isPending = false }

    await disputes.settlePendingDisputes()
    guard !Task.isCancelled else { return }

    switch await actions.answer(sentence.id, roundId, recording) {
    case .graded(let grade):
      answered += 1
      outcomes[index] = grade.isCorrect ? .right : .wrong
      markedTakes[index] = grade.disputeId
      offerDispute(grade.disputeId, audio: recording.audio, at: index)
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
    guard !isPending, !isClosed, case .sentence(let index, _) = step else {
      return
    }

    outcomes[index] = nil
    markedTakes[index] = nil
    leaveTake()
    step = .sentence(index: index, state: .ready(nil))
  }

  func next() async {
    guard !isPending, !isClosed, case .sentence(let index, _) = step else {
      return
    }

    if outcomes[index] == nil {
      outcomes[index] = .skipped
    }

    leaveTake()

    if index + 1 < sentences.count {
      step = .sentence(index: index + 1, state: .ready(nil))
      return
    }

    await finish()
  }

  func finish() async {
    guard !isPending, !isClosed else { return }
    isPending = true
    defer { isPending = false }

    await disputes.settlePendingDisputes()
    guard !Task.isCancelled else { return }

    guard answered > 0 else {
      isClosed = true
      return
    }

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

extension PronunciationRound {
  /// A dispute is pure un-counting: the take leaves the round's count, and its sentence's mark
  /// while that mark is still its own, even once the round moved on.
  private func offerDispute(_ takeId: String?, audio: Data, at index: Int) {
    guard let takeId else {
      dispute = nil
      return
    }

    let dispute = SpokenTakeDispute(takeId: takeId, audio: audio, requests: actions.disputes)
    dispute.onDisputed = { [weak self] in
      guard let self else { return }
      answered -= 1
      if markedTakes[index] == takeId {
        outcomes[index] = .notCounted
      }
    }
    disputes.append(dispute)
    self.dispute = dispute
  }

  /// The take's bar goes, and its audio with it.
  private func leaveTake() {
    dispute?.release()
  }
}

extension PronunciationRound.Sentence {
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
