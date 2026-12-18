import Foundation
import ZoonkWire

/// Core's `chapter-case-situation` and `chapter-case-run`: a case plays in the situation reducer, so
/// the device and the server agree on where a path ends and what it scores.
extension ChapterCase {
  public static let meterMax = 100.0

  /// A case plays in one turn, with no facts, records or rules: only its meters and beats.
  public var scene: SituationEngine.Scene {
    SituationEngine.Scene(
      beats: beats.map { beat in
        Situation.Beat(
          id: beat.id, prompt: beat.prompt,
          moves: beat.moves.map { Situation.Move(id: $0.id, label: $0.label, ops: $0.ops) },
          turn: 0)
      },
      outcomes: outcomes.map(\.id),
      quantities: meters.map {
        Situation.Quantity(
          id: $0.id, label: $0.label, unit: .count, start: Double($0.start), min: 0,
          max: Self.meterMax)
      },
      turns: [Situation.Turn(label: setting, name: setting)])
  }
}

public struct CaseStep: Hashable, Sendable {
  public let beat: ChapterCase.Beat
  public let move: ChapterCase.Move
}

public struct CaseMeterState: Hashable, Sendable {
  public let meter: ChapterCase.Meter
  public let value: Int
  /// How much the last move changed it.
  public let change: Int
}

/// Where the learner's moves leave a case: the next beat, or its outcome.
public enum CasePath: Hashable, Sendable {
  case deciding(beat: ChapterCase.Beat, steps: [CaseStep])
  case ended(outcome: ChapterCase.Outcome, steps: [CaseStep])
  /// A move that isn't on its beat, or a path that goes on past an ending.
  case invalid

  public init(_ content: ChapterCase, choices: [SituationChoice]) {
    let steps = choices.compactMap { choice -> CaseStep? in
      guard let beat = content.beats.first(where: { $0.id == choice.beat }),
        let move = beat.moves.first(where: { $0.id == choice.move })
      else {
        return nil
      }

      return CaseStep(beat: beat, move: move)
    }

    switch SituationEngine.run(content.scene, choices) {
    case .awaiting(let awaited, _):
      if let beat = content.beats.first(where: { $0.id == awaited.id }) {
        self = .deciding(beat: beat, steps: steps)
      } else {
        self = .invalid
      }
    case .ended(let id, _, _):
      if let outcome = content.outcomes.first(where: { $0.id == id }) {
        self = .ended(outcome: outcome, steps: steps)
      } else {
        self = .invalid
      }
    case .invalid:
      self = .invalid
    }
  }

  public var steps: [CaseStep] {
    switch self {
    case .deciding(_, let steps), .ended(_, let steps): steps
    case .invalid: []
    }
  }

  /// A finished path scores the mean of its moves' quality: strong 1, fair half, weak 0.
  public static func score(_ steps: [CaseStep]) -> Double {
    guard !steps.isEmpty else {
      return 0
    }

    let total = steps.reduce(0.0) { sum, step in
      switch step.move.quality {
      case .strong: sum + 1
      case .fair: sum + 0.5
      case .weak: sum
      }
    }

    return total / Double(steps.count)
  }

  /// A finished path passes at a score of half; every path ends, so the learner always finishes.
  public static func grade(_ content: ChapterCase, choices: [SituationChoice]) -> LocalGrade? {
    guard case .ended(let outcome, let steps) = CasePath(content, choices: choices) else {
      return nil
    }

    return LocalGrade(
      isCorrect: score(steps) >= 0.5,
      answerText: steps.map(\.move.label).joined(separator: " → "),
      correctAnswer: nil,
      feedback: outcome.text)
  }

  private static func values(_ content: ChapterCase, _ choices: [SituationChoice]) -> [String:
    Double]
  {
    switch SituationEngine.run(content.scene, choices) {
    case .awaiting(_, let state), .ended(_, _, let state): state.values
    case .invalid: [:]
    }
  }

  /// Each meter after the learner's moves, with how much the last move changed it.
  public static func meters(_ content: ChapterCase, choices: [SituationChoice]) -> [CaseMeterState]
  {
    let now = values(content, choices)
    let before = values(content, Array(choices.dropLast()))

    return content.meters.map { meter in
      let current = Int(now[meter.id] ?? Double(meter.start))
      let previous = Int(before[meter.id] ?? Double(meter.start))
      return CaseMeterState(meter: meter, value: current, change: current - previous)
    }
  }

  /// The skill most notes said to improve, offered as practice.
  public static func practice(_ content: ChapterCase, steps: [CaseStep]) -> ChapterCase.Skill? {
    let improve = steps.flatMap(\.move.notes).filter { $0.kind == .improve }
    let counts = Dictionary(grouping: improve, by: \.skill).mapValues(\.count)

    return content.skills.reduce(nil as ChapterCase.Skill?) { weakest, skill in
      (counts[skill.id] ?? 0) > (weakest.map { counts[$0.id] ?? 0 } ?? 0) ? skill : weakest
    }
  }
}

/// Where a case screen stands. `shown` counts what's on screen: 0 is the intro, and each confirmed
/// move shows one more. The answer holds the confirmed moves plus, while deciding, the move waiting
/// for Confirm.
public enum CaseProgress: Hashable, Sendable {
  case intro
  case deciding(
    beat: ChapterCase.Beat, confirmed: [SituationChoice], steps: [CaseStep],
    pendingMoveId: String?)
  case ended(outcome: ChapterCase.Outcome, confirmed: [SituationChoice], steps: [CaseStep])

  public init(content: ChapterCase, picks: [SituationChoice], shown: Int) {
    guard shown > 0 else {
      self = .intro
      return
    }

    let confirmed = Array(picks.prefix(shown - 1))

    switch CasePath(content, choices: confirmed) {
    case .ended(let outcome, let steps):
      self = .ended(outcome: outcome, confirmed: confirmed, steps: steps)
    case .deciding(let beat, let steps):
      let pending = picks.count >= shown ? picks[shown - 1] : nil
      let isOnBeat = pending?.beat == beat.id && beat.moves.contains { $0.id == pending?.move }
      self = .deciding(
        beat: beat, confirmed: confirmed, steps: steps,
        pendingMoveId: isOnBeat ? pending?.move : nil)
    case .invalid:
      self = .intro
    }
  }

  /// New for each decision, even when a path comes back to the same beat, so its chart scrolls into
  /// view again.
  public var decisionVisual: String? {
    guard case .deciding(let beat, let confirmed, _, _) = self, beat.visual != nil else {
      return nil
    }

    return "\(beat.id)/\(confirmed.count)"
  }
}
