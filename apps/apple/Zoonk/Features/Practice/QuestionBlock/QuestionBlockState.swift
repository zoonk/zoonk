import Foundation

struct SentAnswer: Equatable {
  let answer: PracticeAnswer
  let sender: AnswerSender
  let durationMs: Int
}

extension SentAnswer {
  /// An answer sent again unchanged after it failed to save keeps the time it first took: the wait
  /// on the failure isn't the learner's. A device clock set back mid-question measures below zero,
  /// which the API refuses.
  init(answer: PracticeAnswer, sender: AnswerSender, measuredMs: Int, failed: SentAnswer?) {
    let resent = failed.flatMap { $0.answer == answer ? $0.durationMs : nil }
    self.init(answer: answer, sender: sender, durationMs: resent ?? max(0, measuredMs))
  }
}

enum QuestionBlockPhase: Equatable {
  case alreadyAnswered
  case answerFailed(SentAnswer)
  case answering
  case checking(SentAnswer)
  case feedback(answer: PracticeAnswer, feedback: PracticeFeedback)
  case finishFailed
  case finished(Components.Schemas.StudyBlockCompletion)
  /// A block opened again with every answer in: finishing can prepare the rest of the day, so it
  /// waits for the learner's tap.
  case finishReady
  case finishing

  var acceptsAnswer: Bool {
    switch self {
    case .answering, .answerFailed: true
    default: false
    }
  }

  var checking: AnswerSender? {
    if case .checking(let sent) = self { sent.sender } else { nil }
  }

  var failed: SentAnswer? {
    if case .answerFailed(let sent) = self { sent } else { nil }
  }
}

/// A wrong answer cancels a right one.
struct NetTally: Equatable {
  var first: Bool
  var right: Int
  var scope: PracticeTrueFalseLabels?
  var wrong: Int

  var net: Int { right - wrong }
}

/// `answers` holds this visit's grades; the block's own `answered` marks the ones saved before it,
/// so a reload still counts a blank as neither right nor wrong.
struct QuestionBlockState: Equatable {
  private(set) var saveFailures = 0
  private(set) var answers: [String: PracticeAnsweredMark] = [:]
  private(set) var index: Int
  private(set) var phase: QuestionBlockPhase
  let questions: [PracticeQuestion]
  /// The question asked as it is, since the learner can neither say nor hear its lesson screen today.
  private var plainItemId: String?

  init(questions: [PracticeQuestion]) {
    self.questions = questions
    let first = questions.firstIndex { $0.answered == nil }
    index = first ?? questions.count
    phase = first == nil ? .finishReady : .answering
  }

  var question: PracticeQuestion? {
    questions.indices.contains(index) ? questions[index] : nil
  }

  /// The lesson screen the question in view is played on, which keeps its own checking and verdict.
  /// One this version or the learner can't play leaves the question asked as it is.
  var screen: LessonReplay? {
    guard phase == .answering, let screen = question?.screen, screen.step.kind != .unsupported,
      question?.itemId != plainItemId
    else { return nil }
    return screen
  }

  mutating func check(_ sent: SentAnswer) {
    phase = .checking(sent)
  }

  mutating func answered(_ answer: PracticeAnswer, feedback: PracticeFeedback, itemId: String) {
    saveFailures = 0
    answers[itemId] = PracticeAnsweredMark(blank: feedback.blank, isCorrect: feedback.isCorrect)
    phase = .feedback(answer: answer, feedback: feedback)
  }

  mutating func answerFailed() {
    guard case .checking(let sent) = phase else { return }
    saveFailures += 1
    phase = .answerFailed(sent)
  }

  mutating func alreadyAnswered() {
    saveFailures = 0
    phase = .alreadyAnswered
  }

  /// A block opened again can hold answers past the first question without one.
  mutating func next() {
    let next = questions.indices.first { $0 > index && questions[$0].answered == nil }
    index = next ?? questions.count
    phase = next == nil ? .finishing : .answering
  }

  mutating func screenAnswered(_ mark: PracticeAnsweredMark) {
    guard let question else { return }
    answers[question.itemId] = mark
  }

  mutating func screenUnplayable() {
    plainItemId = question?.itemId
  }

  mutating func finish() {
    phase = .finishing
  }

  mutating func finishFailed() {
    saveFailures += 1
    phase = .finishFailed
  }

  mutating func finished(_ completion: Components.Schemas.StudyBlockCompletion) {
    saveFailures = 0
    phase = .finished(completion)
  }

  var segments: [TaskSegment] {
    questions.enumerated().map { position, question in
      guard let mark = answers[question.itemId] ?? question.answered else {
        return position == index ? .current : .ahead
      }

      if mark.blank {
        return .done
      }

      return mark.isCorrect ? .right : .wrong
    }
  }

  func netTally(in detail: QuestionBlockDetail) -> NetTally? {
    guard let question, detail.isNetScored(question) else { return nil }

    let scored = questions.filter { detail.isNetScored($0) }
    let graded = scored.compactMap { answers[$0.itemId] ?? $0.answered }
    let right = graded.filter(\.isCorrect).count
    let blank = graded.filter { !$0.isCorrect && $0.blank }.count
    return NetTally(
      first: scored.first?.itemId == question.itemId, right: right,
      scope: scored.count == questions.count ? nil : detail.trueFalseLabels,
      wrong: graded.count - right - blank)
  }
}

extension QuestionBlockDetail {
  /// Cebraspe's net scoring, where a wrong answer cancels a right one.
  func isNetScored(_ question: PracticeQuestion?) -> Bool {
    if let capsule = block.capsules.first(where: { $0.key == question?.capsuleKey }) {
      return capsule.format == .swipe
    }

    return block.netScored
  }

  func continuesSet(at index: Int) -> Bool {
    guard index > 0, questions.indices.contains(index), let set = questions[index].set else {
      return false
    }

    return questions[index - 1].set?.id == set.id
  }
}

enum DrillStage: Equatable {
  case idea
  case open

  /// A gap's idea opens only on the first question of its drill.
  static func opening(drill: PracticeDrill?, isFirstOfDrill: Bool) -> DrillStage {
    if isFirstOfDrill, drill?.isIdeaFirst == true {
      return .idea
    }

    return .open
  }
}
