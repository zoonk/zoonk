import Foundation

enum DuelDecision: Equatable {
  case lost
  case won

  /// Mirrors core's `getDuelDecision`. A set of questions with no duel asks every question; a pass
  /// mark of 0 (a language call) is never decided.
  static func decide(answered: Int, correct: Int, isDuel: Bool, passMark: Int, questions: Int)
    -> DuelDecision?
  {
    if !isDuel || passMark <= 0 { return nil }
    if correct >= passMark { return .won }
    let missed = answered - correct
    return missed > 0 && questions - missed < passMark ? .lost : nil
  }
}

extension Components.Schemas.Checkpoint {
  /// Mirrors core's `isTricksterDuel`: a phase's fight or the week's. An older weekly question set
  /// has no duel.
  var isDuel: Bool { kind != .weekly || weeklyActivity == .trickster }
}

/// What each answer did to the fight shows after it, never the answer or why; the result explains
/// them.
struct CheckpointDuelState: Equatable {
  enum Failure: Equatable { case answer, finish }

  struct Feedback: Equatable {
    let answer: PracticeAnswer
    let isCorrect: Bool
    let itemId: String
  }

  private(set) var completion: Components.Schemas.StudyBlockCompletion?
  private(set) var saveFailures = 0
  private(set) var failure: Failure?
  private(set) var feedback: Feedback?
  /// The answers given in this visit, so the review marks the learner's own pick.
  private(set) var given: [String: PracticeAnswer] = [:]
  private(set) var isPending = false
  private(set) var isResult: Bool
  private(set) var reinforcementLessons: Int
  private(set) var transcripts: [String: [PracticeTranscriptLine]] = [:]
  private(set) var verdicts: [String: Bool]
  /// Right answers in a row, the one just checked included.
  private(set) var streak: Int
  let isDuel: Bool
  let passMark: Int
  let questions: [PracticeQuestion]

  /// A finished checkpoint opens on its result, a started one where the learner left it.
  init(load: CheckpointLoad) {
    let checkpoint = load.checkpoint
    var verdicts: [String: Bool] = [:]

    for answer in checkpoint.answeredQuestions ?? [] { verdicts[answer.itemId] = answer.isCorrect }
    for question in load.questions {
      if let answered = question.answered { verdicts[question.itemId] = answered.isCorrect }
    }

    let asked = load.questions.compactMap { $0.answered?.isCorrect }
    self.verdicts = verdicts
    streak = asked.reversed().prefix { $0 }.count
    isDuel = checkpoint.isDuel
    passMark = checkpoint.passMark
    questions = load.questions
    reinforcementLessons = checkpoint.reinforcementLessons
    isResult = checkpoint.status == .completed || checkpoint.endedWithoutQuestions == true
  }

  mutating func confirm() {
    failure = nil
    isPending = true
  }

  mutating func failed(_ failure: Failure) {
    saveFailures += 1
    self.failure = failure
    isPending = false
  }

  mutating func answered(
    _ answer: PracticeAnswer, isCorrect: Bool, itemId: String, reinforcementLessons: Int?,
    transcript: [PracticeTranscriptLine]?, setId: String?
  ) {
    saveFailures = 0
    feedback = Feedback(answer: answer, isCorrect: isCorrect, itemId: itemId)
    given[itemId] = answer
    isPending = false
    verdicts[itemId] = isCorrect
    streak = isCorrect ? streak + 1 : 0
    self.reinforcementLessons = reinforcementLessons ?? self.reinforcementLessons

    if let transcript, let setId {
      transcripts[setId] = transcript
    }
  }

  mutating func next() {
    feedback = nil
  }

  mutating func finishing() {
    failure = nil
    isPending = true
  }

  mutating func finished(_ completion: Components.Schemas.StudyBlockCompletion) {
    saveFailures = 0
    self.completion = completion
    feedback = nil
    isPending = false
    isResult = true
  }

  var questionCount: Int { Set(questions.map(\.itemId)).union(verdicts.keys).count }

  var correct: Int { verdicts.values.filter(\.self).count }

  func passed(_ checkpoint: Components.Schemas.Checkpoint) -> Bool {
    !isDuel || (completion?.checkpoint?.passed ?? checkpoint.result?.passed ?? false)
  }

  func resultBeats(
    for checkpoint: Components.Schemas.Checkpoint, moment: BlockMoment?
  ) -> [StoryBeat] {
    if let beats = moment?.story?.shownBeats, !beats.isEmpty {
      return beats
    }

    if let moment, !isDuel, moment.story == nil {
      return moment.storyBeats(taskKind: .checkpoint)
    }

    let result = completion?.checkpoint
    let correct = result?.correct ?? checkpoint.result?.correct ?? self.correct
    let total = result?.total ?? checkpoint.result?.total ?? questionCount
    let won = passed(checkpoint)
    let brainPower =
      completion?.brainPower ?? checkpoint.result?.brainPower
      ?? (won ? checkpoint.reward.brainPower : 0)
    let id = "checkpoint:\(checkpoint.sessionId)"

    let reopensWithoutPrize = completion == nil && won && !checkpoint.reward.badge
    if !isDuel || reopensWithoutPrize {
      return [
        .done(
          StoryBeat.Done(
            id: "done:\(id)", brainPower: brainPower, correct: correct, total: total,
            netScore: nil, taskKind: .checkpoint))
      ]
    }

    let duel = StoryBeat.duelOutcome(
      StoryBeat.DuelOutcome(
        id: "duel:\(id)", answered: total,
        badgeId: won && checkpoint.reward.badge ? "badge" : nil, brainPower: brainPower,
        correct: correct, outcome: won ? "won" : "lost", passMark: passMark,
        wins: checkpoint.result?.wins, prizeBrainPower: checkpoint.result?.prizeBrainPower))

    return [duel] + (won ? StoryBeat.earned(from: moment?.day, id: id) : [])
  }

  var decision: DuelDecision? {
    DuelDecision.decide(
      answered: verdicts.count, correct: correct, isDuel: isDuel, passMark: passMark,
      questions: questionCount)
  }

  /// His shield's plates, one for each right answer the fight needs.
  var plates: Int { passMark }

  /// The misses that lose the fight: one more than it can spare.
  var chances: Int { max(questionCount - passMark + 1, 0) }

  var broken: Int { min(correct, plates) }

  var misses: Int { min(verdicts.count - correct, chances) }

  var isDone: Bool { decision != nil || verdicts.count == questionCount }

  /// The question whose verdict shows, else the first without one; none once the duel is decided.
  var currentQuestion: PracticeQuestion? {
    if let itemId = feedback?.itemId, let question = questions.first(where: { $0.itemId == itemId })
    {
      return question
    }

    if decision != nil { return nil }
    return questions.first { verdicts[$0.itemId] == nil }
  }

  var segments: [TaskSegment] {
    let current = currentQuestion?.itemId

    return questions.map { question in
      if let verdict = verdicts[question.itemId] { return verdict ? .right : .wrong }
      return question.itemId == current ? .current : .ahead
    }
  }
}
