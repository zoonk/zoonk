import Foundation

/// A question of an open sitting, with the sitting it counts in.
struct FocusTestQuestion: Equatable {
  let question: PracticeQuestion
  let labels: PracticeTrueFalseLabels
  let sitting: FocusTest.Sitting
}

/// What the Focus test shows, from its placement read. Main's `toFocusTestPhase`.
enum FocusTestPhase: Equatable {
  case loading
  case unavailable
  /// `answered`: the learner has test answers, so leaving the wait uses them.
  case waiting(answered: Bool, failure: GenerationFailure?, sitting: FocusTest.Sitting? = nil)
  case invitation(FocusTest)
  case question(FocusTestQuestion)
  /// A sitting that's over and not closed yet: the learner came back to it, or closing it failed.
  case ended(FocusTest.Sitting)
  case checkpoint(FocusTest)

  var sitting: FocusTest.Sitting? {
    switch self {
    case .question(let asked): asked.sitting
    case .ended(let sitting): sitting
    case .waiting(_, _, let sitting): sitting
    default: nil
    }
  }

  func isAsking(_ asked: FocusTestQuestion) -> Bool {
    guard case .question(let current) = self else { return false }
    return current.sitting.id == asked.sitting.id
      && current.question.itemId == asked.question.itemId
  }

  var isWaiting: Bool {
    if case .waiting = self { true } else { false }
  }

  /// A wait nothing went wrong in, which reads until its questions come.
  var readsForQuestions: Bool {
    if case .waiting(_, failure: nil, _) = self { true } else { false }
  }

  init(_ placement: GoalPlacement, opening: Bool) {
    self.init(
      status: placement.status,
      focusTest: placement.focusTest.flatMap { try? PracticeJSON.recode($0, as: FocusTest.self) },
      next: placement.next.flatMap { try? PracticeJSON.recode($0, as: PracticeQuestion.self) },
      labels: placement.trueFalseLabels == .rightWrong ? .rightWrong : .trueFalse,
      opening: opening)
  }

  /// `opening` is the screen's first read: with no sitting open, it offers the test or shows its
  /// result while questions are written; an open sitting goes on with its next question.
  init(
    status: Components.Schemas.PlacementStatus, focusTest: FocusTest?, next: PracticeQuestion?,
    labels: PracticeTrueFalseLabels, opening: Bool
  ) {
    switch status {
    case .unavailable, .unrecognized:
      self = .unavailable
    case .preparing, .waitingForQuestions, .failed:
      let resting = opening && focusTest?.sitting == nil ? focusTest.flatMap(Self.resting) : nil
      self =
        resting
        ?? .waiting(
          answered: focusTest?.checkpoint != nil, failure: status == .failed ? .generation : nil,
          sitting: focusTest?.sitting)
    case .asking, .done:
      guard let focusTest else {
        self = .unavailable
        return
      }

      guard let sitting = focusTest.sitting else {
        self = Self.resting(focusTest) ?? .unavailable
        return
      }

      guard let next else {
        self = .ended(sitting)
        return
      }

      let asked = FocusTestQuestion(question: next, labels: labels, sitting: sitting)

      self = .question(asked)
    }
  }

  /// Nil when there's no result to show and nothing to offer.
  static func resting(_ focusTest: FocusTest) -> Self? {
    if focusTest.checkpoint != nil {
      return .checkpoint(focusTest)
    }

    return focusTest.offer == nil ? nil : .invitation(focusTest)
  }
}

struct FocusSubmission: Codable, Equatable {
  let answer: PracticeAnswer?
  let durationMs: Int
  private let key: String
  private let answered: Int

  init(_ asked: FocusTestQuestion, answer: PracticeAnswer? = nil, durationMs: Int = 0) {
    self.answer = answer
    self.durationMs = durationMs
    key = Self.key(asked)
    answered = asked.sitting.answered
  }

  private static func key(_ asked: FocusTestQuestion) -> String {
    "focus.unsent.\(asked.sitting.id).\(asked.question.itemId)"
  }

  func belongs(to asked: FocusTestQuestion) -> Bool {
    key == Self.key(asked) && (answer != nil || answered == asked.sitting.answered)
  }

  private static func read(_ key: String, in defaults: UserDefaults) -> Self? {
    defaults.data(forKey: key).flatMap {
      try? JSONDecoder().decode(Self.self, from: $0)
    }
  }

  static func restore(_ asked: FocusTestQuestion, in defaults: UserDefaults = .standard) -> Self? {
    guard let saved = read(key(asked), in: defaults), saved.belongs(to: asked) else { return nil }
    return saved
  }

  func keep(in defaults: UserDefaults = .standard) {
    if let data = try? JSONEncoder().encode(self) {
      defaults.set(data, forKey: key)
    }
  }

  func drop(in defaults: UserDefaults = .standard) {
    if Self.read(key, in: defaults) == self { defaults.removeObject(forKey: key) }
  }
}
