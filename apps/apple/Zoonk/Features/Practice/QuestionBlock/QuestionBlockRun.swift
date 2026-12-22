import Foundation
import Observation

protocol QuestionBlockClient: Sendable {
  func answer(itemId: String, answer: PracticeAnswer, durationMs: Int) async throws
    -> StudyAnswerOutcome
  func finish() async throws -> Components.Schemas.StudyBlockCompletion
}

struct QuestionBlockWriteObsolete: Error {}

struct LiveQuestionBlockClient: QuestionBlockClient {
  let practice: PracticeStore
  let sessionId: String
  let blockId: String

  func answer(itemId: String, answer: PracticeAnswer, durationMs: Int) async throws
    -> StudyAnswerOutcome
  {
    let (practice, sessionId, blockId) = (practice, sessionId, blockId)
    return try Self.value(
      await practice.write(.answered) { identity in
        try await practice.api.answerStudy(
          token: identity.bearerToken, sessionId: sessionId, blockId: blockId, itemId: itemId,
          answer: answer, durationMs: durationMs)
      })
  }

  func finish() async throws -> Components.Schemas.StudyBlockCompletion {
    try await finish(played: nil)
  }

  func finish(played: PlayedSet?) async throws -> Components.Schemas.StudyBlockCompletion {
    let (practice, sessionId, blockId) = (practice, sessionId, blockId)
    return try Self.value(
      await practice.write(.finished) { identity in
        try await practice.api.finishStudyBlock(
          token: identity.bearerToken, sessionId: sessionId, blockId: blockId, played: played)
      })
  }

  private static func value<Value>(_ write: PracticeWrite<Value>) throws -> Value {
    switch write {
    case .done(let value): return value
    case .refused(let refusal): throw refusal
    case .failed(let error): throw error
    case .obsolete: throw QuestionBlockWriteObsolete()
    }
  }
}

/// Failures read as failed with a retry, never as stuck.
@MainActor
@Observable
final class QuestionBlockRun {
  private(set) var state: QuestionBlockState
  let detail: QuestionBlockDetail
  /// The answer Check would send for the question in view; nil until complete.
  var draft: PracticeAnswer?
  private(set) var drillStage: DrillStage = .open
  /// Set when the block isn't active anymore (finished or skipped elsewhere): the host reads where
  /// the session stands.
  private(set) var needsRefresh = false

  private let client: any QuestionBlockClient
  private let now: () -> Date
  /// When the question in view was shown, which its answer's time counts from.
  private var shownAt: Date
  private var pause = QuestionPause<Date>()

  func setActive(_ active: Bool) {
    let instant = now()
    if let paused = pause.setActive(active, now: instant) {
      shownAt.excludeQuestionPause(from: paused, to: instant)
    }
  }

  /// The block's say-it, played in place of the questions it replaces, when this run plays it.
  let sayIt: StudySayIt?

  /// `canSayIt`: this device can answer a say-it today, out loud or on its listening version. A
  /// learner who can do neither gets the questions it replaces, as a lesson leaves that screen out.
  init(
    detail: QuestionBlockDetail, client: any QuestionBlockClient, canSayIt: Bool = false,
    now: @escaping () -> Date = Date.init
  ) {
    let run = Self.sayItRun(detail, canSayIt: canSayIt)
    self.detail = run.detail
    sayIt = run.slot == nil ? nil : detail.sayIt
    self.client = client
    self.now = now
    state = QuestionBlockState(questions: run.detail.questions, sayIt: run.slot)
    shownAt = now()
    drillStage = openingStage()
  }

  /// Main's `getSayItRun`: the block without the questions its say-it replaces, and the say-it
  /// last. Without a say-it, or without a way to play it, the block is unchanged.
  private static func sayItRun(_ detail: QuestionBlockDetail, canSayIt: Bool) -> (
    detail: QuestionBlockDetail, slot: SayItSlot?
  ) {
    guard canSayIt, let sayIt = detail.sayIt else {
      return (detail, nil)
    }

    var shown = detail
    shown.questions = detail.questions.filter { !sayIt.replacesItemIds.contains($0.itemId) }
    return (shown, SayItSlot(index: shown.questions.count, answer: sayIt.answered?.isCorrect))
  }

  var question: PracticeQuestion? { state.question }

  var drill: PracticeDrill? { question?.drill }

  var isFirstOfDrill: Bool {
    guard let question, question.drill != nil else { return false }
    let previous =
      state.questions.indices.contains(state.index - 1) ? state.questions[state.index - 1] : nil
    return previous?.mistakeId != question.mistakeId
  }

  var askTarget: PracticeAskTarget? {
    if drillStage == .idea {
      return drill?.lesson.map(PracticeAskTarget.lesson)
    }

    let answered: Bool
    switch state.phase {
    case .feedback:
      answered = true
    case .answering, .checking, .answerFailed:
      answered = false
    case .alreadyAnswered, .finishFailed, .finished, .finishReady, .finishing:
      return nil
    }

    guard let question, question.isBankQuestion else { return nil }

    return .question(
      itemId: question.itemId, question: question.question, blockId: detail.block.id,
      answered: answered)
  }

  func submit(_ answer: PracticeAnswer, by sender: AnswerSender = .check) async {
    await send(
      SentAnswer(
        answer: answer, sender: sender, measuredMs: Int(now().timeIntervalSince(shownAt) * 1000),
        failed: state.phase.failed))
  }

  func retryAnswer() async {
    guard case .answerFailed(let sent) = state.phase else { return }
    await send(sent)
  }

  private func send(_ sent: SentAnswer) async {
    guard let question, state.phase.acceptsAnswer else { return }

    state.check(sent)

    do {
      switch try await client.answer(
        itemId: question.itemId, answer: sent.answer, durationMs: sent.durationMs)
      {
      case .answered(let feedback):
        state.answered(sent.answer, feedback: feedback, itemId: question.itemId)
      case .alreadyAnswered:
        state.alreadyAnswered()
      case .blockNotActive:
        needsRefresh = true
      }
    } catch is QuestionBlockWriteObsolete {
      return
    } catch {
      state.answerFailed()
    }
  }

  func next() async {
    state.next()
    draft = nil
    shownAt = now()
    drillStage = openingStage()

    if state.phase == .finishing {
      await finish()
    }
  }

  /// Ends the say-it with its answer and goes on, to the end when it's last.
  func saidIt(isCorrect: Bool) async {
    state.saidIt(isCorrect: isCorrect)
    draft = nil
    shownAt = now()
    drillStage = openingStage()

    if state.phase == .finishing {
      await finish()
    }
  }

  func finish() async {
    state.finish()

    do {
      state.finished(try await client.finish())
    } catch is QuestionBlockWriteObsolete {
      return
    } catch {
      state.finishFailed()
    }
  }

  func startDrill() {
    shownAt = now()
    drillStage = .open
  }

  private func openingStage() -> DrillStage {
    DrillStage.opening(drill: drill, isFirstOfDrill: isFirstOfDrill)
  }
}
