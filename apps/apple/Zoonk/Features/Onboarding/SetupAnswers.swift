import Foundation

/// An answer on its way to the server, in the order the learner gave it.
struct QueuedAnswer: Equatable, Sendable {
  let id: Int
  let answer: OnboardingAnswer
  let step: Components.Schemas.PathOnboardingStep
  /// "Skip all" and "Don't ask me these again" answer every About you question.
  let skipsProfile: Bool
}

/// A refused answer is back on its question, with what was sent and why it wasn't taken.
struct RefusedAnswer: Equatable, Sendable {
  let answer: QueuedAnswer
  let refusal: OnboardingError
}

/// Main's `AnswerQueue`.
struct AnswerQueue: Equatable, Sendable {
  var answers: [QueuedAnswer] = []
  /// A save that didn't reach the server: nothing is sent until the learner tries again.
  var failed = false
  /// Saves that failed in a row, so a retry that fails again reads differently.
  var failures = 0
  /// The latest answer to each step this visit, saved or not: a screen Back reopens shows it.
  var given: [Components.Schemas.PathOnboardingStep: OnboardingAnswer] = [:]
  var nextID = 1
  var refused: RefusedAnswer?
  /// The answer out now; one at a time, the oldest first.
  var sending: Int?
  /// An answer that decides what follows: its screen stays until it's saved.
  var waitingOn: Int?
}

/// Main's `answered-step.ts`: setup moves on as soon as an answer is given, and the answers save
/// in the order given, one at a time. The steps are always the server's latest; they still list
/// the steps whose answers are on their way.
struct SetupAnswers: Equatable, Sendable {
  typealias Step = Components.Schemas.PathOnboardingStep

  /// The goal the steps are for: an answer that moves it to another goal starts over there.
  let goalID: String
  var current: Step
  var history: [Step]
  var queue = AnswerQueue()

  init(goalID: String, steps: [Step], history: [Step] = []) {
    self.goalID = goalID
    self.current = steps.first ?? .plan
    self.history = history
  }

  /// These read the server, so they open on their loading state until every answer before them is
  /// saved.
  static func isGate(_ step: Step) -> Bool {
    step == .placement || step == .plan
  }

  private static func isCovered(_ step: Step, by answers: [QueuedAnswer]) -> Bool {
    answers.contains { $0.step == step || ($0.skipsProfile && step.profileQuestion != nil) }
  }

  /// The first step the server still lists that no answer on its way covers.
  static func nextStep(_ steps: [Step], answers: [QueuedAnswer]) -> Step {
    steps.first { !isCovered($0, by: answers) } ?? .plan
  }

  /// The steps still ahead as the learner sees them: those whose answers are on their way are done.
  func stepsAhead(_ steps: [Step]) -> [Step] {
    steps.filter { !Self.isCovered($0, by: queue.answers) }
  }

  /// The steps behind the learner that they answered this visit: what an earlier one settled isn't in
  /// the count this visit told them.
  var answeredThisVisit: [Step] {
    history.filter { queue.given[$0] != nil }
  }

  /// A gate waits while any answer before it is on its way, except while a refusal holds them:
  /// the refused question shows, since nothing goes out until it's answered again.
  var waitsForAnswers: Bool {
    Self.isGate(current) && !queue.answers.isEmpty && queue.refused == nil
  }

  /// Back and Start over wait for an answer that decides what follows, until its save fails.
  var isWaiting: Bool {
    queue.waitingOn != nil && !queue.failed
  }

  /// The answer refused on the screen shown, with what was sent.
  var refusedHere: RefusedAnswer? {
    queue.refused.flatMap { $0.answer.step == current ? $0 : nil }
  }

  /// The learner's latest answer to the screen shown this visit (saved, on its way or refused), so
  /// it opens on what they chose.
  var givenHere: OnboardingAnswer? {
    queue.given[current]
  }

  mutating func askRequired(_ required: [Step]) {
    guard Self.isGate(current), let next = stepsAhead(required).first else { return }
    history = Self.arrive(history, at: next)
    current = next
  }

  /// Opens an earlier step from the screen shown, which Back returns to.
  mutating func open(_ step: Step) {
    history.append(current)
    current = step
  }

  /// Reaching a screen already in the history returns to it as it was, so Back skips the questions
  /// opened from it.
  private static func arrive(_ history: [Step], at next: Step) -> [Step] {
    guard let seen = history.firstIndex(of: next) else {
      return history
    }

    return Array(history[..<seen])
  }

  /// The answer for the screen shown is the one taken; an unsent answer to the same step is
  /// replaced.
  private mutating func enqueue(_ answer: OnboardingAnswer, skipsProfile: Bool) -> Int {
    let id = queue.nextID
    let queued = QueuedAnswer(id: id, answer: answer, step: current, skipsProfile: skipsProfile)
    let kept = queue.answers.filter { $0.step != current || $0.id == queue.sending }

    // A refused answer's new one goes first and lets the answers held behind it go.
    let answersRefused = queue.refused?.answer.step == current
    queue.answers = answersRefused ? [queued] + kept : kept + [queued]
    queue.failed = false
    queue.given[current] = answer
    queue.nextID = id + 1

    if answersRefused {
      queue.refused = nil
    }

    return id
  }

  /// The learner answered the screen shown. It moves on at once unless the answer decides what
  /// follows (`waits`), whose screen stays until it's saved. An answer for a screen not shown is
  /// ignored, so two presses on one screen answer it once.
  mutating func answer(
    _ answer: OnboardingAnswer, for step: Step, skipsProfile: Bool = false, waits: Bool = false,
    steps: [Step]
  ) {
    let waiting = queue.waitingOn
    // A waiting answer whose save failed can be corrected on its screen; anything else waits for
    // its reply.
    let correctsFailed =
      queue.failed && queue.answers.contains { $0.id == waiting && $0.step == step }

    guard current == step, waiting == nil || correctsFailed else {
      return
    }

    let id = enqueue(answer, skipsProfile: skipsProfile)

    guard !waits, waiting == nil else {
      queue.waitingOn = id
      return
    }

    let next = Self.nextStep(steps, answers: queue.answers)
    history = Self.arrive(history + [step], at: next)
    current = next
  }

  /// The oldest answer to send now, or nil while one is out, a save failed or a refusal holds the
  /// rest.
  var answerToSend: QueuedAnswer? {
    guard queue.sending == nil, !queue.failed else {
      return nil
    }

    // A refusal holds the answers after it, but not one the learner went Back to and waits on.
    guard queue.refused == nil else {
      return queue.answers.first { $0.id == queue.waitingOn }
    }

    return queue.answers.first
  }

  mutating func markSending(_ id: Int) {
    queue.sending = id
  }

  /// A saved answer brings the server's steps. The screen shown stays, except a waiting answer's,
  /// which moves on now, and a gate's, which goes where the latest steps say once nothing is on
  /// its way. A reply for another goal starts over there.
  mutating func save(_ id: Int, goalID: String, steps: [Step]) {
    let saved = queue.answers.first { $0.id == id }
    queue.answers.removeAll { $0.id == id }
    queue.sending = nil
    queue.failures = 0

    guard goalID == self.goalID else {
      self = SetupAnswers(goalID: goalID, steps: steps)
      return
    }

    if let saved, queue.waitingOn == id {
      let next = Self.nextStep(steps, answers: queue.answers)
      history = Self.arrive(history + [saved.step], at: next)
      current = next
      queue.waitingOn = nil
    } else if Self.isGate(current), queue.answers.isEmpty {
      let next = Self.nextStep(steps, answers: [])
      history = Self.arrive(history, at: next)
      current = next
    }
  }

  /// A save that didn't reach the server: everything stays, and nothing is sent until the learner
  /// tries again or answers the next question.
  mutating func fail() {
    queue.failed = true
    queue.failures += 1
    queue.sending = nil
  }

  mutating func retry() {
    queue.failed = false
  }

  /// A refused answer leaves the queue and its question comes back with what was sent and why; the
  /// answers after it wait until that question is answered again.
  mutating func refuse(_ id: Int, because refusal: OnboardingError) {
    guard let refused = queue.answers.first(where: { $0.id == id }) else {
      return
    }

    queue.answers.removeAll { $0.id == id }
    queue.refused = RefusedAnswer(answer: refused, refusal: refusal)
    queue.sending = nil
    queue.waitingOn = nil

    if let back = history.firstIndex(of: refused.step) {
      history.removeSubrange(back...)
    }

    current = refused.step
  }

  /// Back opens the screen before, at once, even while its answer is on its way. `returns` says
  /// whether a step in the history can still be shown, such as follow-ups the server no longer
  /// has.
  mutating func back() {
    guard let index = history.lastIndex(where: { $0 != current }) else {
      return
    }

    current = history[index]
    history.removeSubrange(index...)

    // A waiting answer whose save failed stops holding the screens once the learner leaves it.
    if queue.failed {
      queue.waitingOn = nil
    }
  }

  var canGoBack: Bool {
    history.contains { $0 != current }
  }
}
