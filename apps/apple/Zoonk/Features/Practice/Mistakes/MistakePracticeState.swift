import Foundation

/// Which open mistakes a run asks: the notebook's, one skill's, a day block's, or a finished mock's.
enum MistakePracticeScope: Hashable, Sendable {
  case notebook
  case skill(String)
  case block(String)
  case mock(String)

  init(skillId: String?, blockId: String?, mockId: String?) {
    if let skillId {
      self = .skill(skillId)
    } else if let blockId {
      self = .block(blockId)
    } else if let mockId {
      self = .mock(mockId)
    } else {
      self = .notebook
    }
  }

  var skillId: String? {
    if case .skill(let id) = self { id } else { nil }
  }

  var blockId: String? {
    if case .block(let id) = self { id } else { nil }
  }

  var mockId: String? {
    if case .mock(let id) = self { id } else { nil }
  }

  /// "Practice again" only while the server says a mistake from an earlier day is still open in
  /// the scope, the one case where another run can fix something today. A day's block never
  /// offers it: the day goes on.
  func offersPracticeAgain(hasMorePractice: Bool?) -> Bool {
    blockId == nil && hasMorePractice == true
  }

  /// A day's practice whose mistakes were all fixed elsewhere: its run's title and its row's on
  /// Today.
  static let alreadyFixed = LocalizedStringResource(
    "Already fixed", table: "Practice",
    comment:
      "Title when a day's practice of mistakes opens and every one of its mistakes was already fixed elsewhere."
  )

  /// The goal the run names: a mock's or a day's block's run takes it from its own sitting or
  /// block, so it still works after the learner switched goals.
  func goal(_ activeGoalId: String?) -> String? {
    mockId == nil && blockId == nil ? activeGoalId : nil
  }
}

struct MistakePracticeStep: Equatable {
  let entry: MistakePracticeEntry
  let isFirstOfEntry: Bool
  let question: PracticeQuestion?
}

enum MistakePracticePhase: Equatable {
  case answerFailed(SentAnswer)
  case answering
  case checking(SentAnswer)
  case ended(Components.Schemas.MistakePracticeCompletion?)
  case ending
  case feedback(answer: PracticeAnswer, grade: MistakePracticeGrade, sender: AnswerSender)
  case idea
  case lessonChecking
  case lessonFeedback

  var failed: SentAnswer? {
    if case .answerFailed(let sent) = self { sent } else { nil }
  }
}

/// The run keeps the questions it started with: a fixed mistake leaves the server's practice, not the
/// run in progress.
struct MistakePracticeState: Equatable {
  private(set) var saveFailures = 0
  private(set) var fixed: Int
  private(set) var answerIds: [String] = []
  private let resumed: Int
  private(set) var index: Int
  private(set) var phase: MistakePracticePhase
  private(set) var reached = PracticeReached.nothing
  let steps: [MistakePracticeStep]
  private(set) var verdicts: [TaskSegment] = []
  /// Answers "I said it right" took back: still sent with the run's end, which leaves them out.
  private(set) var notCountedAnswerIds: Set<String> = []
  private var answerPositions: [String: Int] = [:]

  init(entries: [MistakePracticeEntry], progress: [Components.Schemas.MistakePracticeProgress] = [])
  {
    resumed = max(0, progress.count - (entries.first?.submitted == nil ? 0 : 1))
    index = resumed
    fixed = progress.reduce(0) { $0 + $1.fixed }
    answerIds = progress.compactMap(\.answerId)
    notCountedAnswerIds = Set(progress.filter(\.disputed).compactMap(\.answerId))
    verdicts = progress.map { result in
      if result.disputed { return .done }
      switch result.verdict {
      case .right: return .right
      case .wrong: return .wrong
      case .read, .unrecognized: return .done
      }
    }
    steps = entries.flatMap { entry in
      if entry.lesson != nil {
        return [MistakePracticeStep(entry: entry, isFirstOfEntry: true, question: nil)]
      }
      return entry.questions.enumerated().map { position, question in
        MistakePracticeStep(entry: entry, isFirstOfEntry: position == 0, question: question)
      }
    }
    phase = steps.isEmpty && progress.isEmpty ? .ended(nil) : Self.opening(steps.first)
  }

  var step: MistakePracticeStep? {
    let pending = index - resumed
    return steps.indices.contains(pending) ? steps[pending] : nil
  }

  /// Again after a save that didn't go through too.
  var acceptsAnswer: Bool {
    switch phase {
    case .answering, .answerFailed: true
    default: false
    }
  }

  var askTarget: PracticeAskTarget? {
    guard let step else { return nil }

    let answered: Bool
    switch phase {
    case .idea:
      return step.entry.drill.lesson.map(PracticeAskTarget.lesson)
    case .feedback:
      answered = true
    case .answering, .checking, .answerFailed:
      answered = false
    case .ending, .ended, .lessonChecking, .lessonFeedback:
      return nil
    }

    guard step.entry.tutorAvailable, let question = step.question else { return nil }

    return .question(
      itemId: question.itemId, question: question.question, blockId: nil, answered: answered,
      mistakeId: step.entry.mistakeId)
  }

  /// A content gap's first question waits behind its idea.
  private static func opening(_ step: MistakePracticeStep?) -> MistakePracticePhase {
    guard let step else { return .ending }
    if step.entry.submitted != nil { return .lessonFeedback }
    if step.isFirstOfEntry, step.entry.ideasFirst, step.entry.drill.isIdeaFirst { return .idea }
    return .answering
  }

  mutating func start() {
    phase = .answering
  }

  mutating func check(_ sent: SentAnswer) {
    phase = .checking(sent)
  }

  mutating func answerFailed() {
    guard case .checking(let sent) = phase else { return }
    saveFailures += 1
    phase = .answerFailed(sent)
  }

  mutating func answered(_ grade: MistakePracticeGrade) {
    guard case .checking(let sent) = phase else { return }
    let (answer, sender) = (sent.answer, sent.sender)

    record(
      grade,
      verdict: answer.isDontKnow ? .done : (grade.isCorrect ? .right : .wrong))
    phase = .feedback(answer: answer, grade: grade, sender: sender)
  }

  mutating func checkingLesson() { phase = .lessonChecking }

  mutating func lessonFailed() { phase = .answering }

  mutating func answeredLesson(_ grade: MistakePracticeGrade) {
    if let id = grade.answerId, answerIds.contains(id) {
      phase = .lessonFeedback
      return
    }
    record(
      grade,
      verdict: grade.lessonResult?.checked == false
        ? .done : (grade.isCorrect ? .right : .wrong))
    phase = .lessonFeedback
  }

  /// "I said it right" took a wrong spoken answer back: it counts neither way.
  mutating func notCounted(_ answerId: String) {
    guard let position = answerPositions[answerId], verdicts[position] == .wrong else { return }
    verdicts[position] = .done
    notCountedAnswerIds.insert(answerId)
  }

  private mutating func record(_ grade: MistakePracticeGrade, verdict: TaskSegment) {
    saveFailures = 0
    fixed += grade.fixedMistakeIds.count
    if let answerId = grade.answerId {
      answerIds.append(answerId)
      answerPositions[answerId] = verdicts.count
    }

    reached = reached.merged(with: grade.reached)
    verdicts.append(verdict)
  }

  mutating func next() {
    index += 1
    phase = Self.opening(step)
  }

  mutating func end() {
    phase = .ending
  }

  mutating func ended(_ summary: Components.Schemas.MistakePracticeCompletion?) {
    if let summary, let level = summary.reached.level {
      reached = reached.merged(
        with: PracticeReached(
          energy: summary.reached.energy,
          level: .init(
            brainPower: level.brainPower, color: level.color.rawValue, level: level.level)))
    } else if let energy = summary?.reached.energy {
      reached = reached.merged(with: PracticeReached(energy: energy, level: nil))
    }
    phase = .ended(summary)
  }

  /// The run's answers that count.
  var countedAnswers: Int {
    answerIds.count - notCountedAnswerIds.count
  }

  /// The run's answers graded right, for its score.
  var rightAnswers: Int {
    verdicts.filter { $0 == .right }.count
  }

  var segments: [TaskSegment] {
    (0..<(resumed + steps.count)).map { position in
      if verdicts.indices.contains(position) { return verdicts[position] }
      return position == index ? .current : .ahead
    }
  }
}
