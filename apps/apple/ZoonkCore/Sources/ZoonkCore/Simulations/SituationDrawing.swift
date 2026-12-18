import Foundation
import ZoonkWire

/// Core's `situation-drawing`: a situation's `drawing` view at the state a screen shows.
extension SituationEngine {
  /// A state a screen shows, at the turn it's in: a beat awaiting a move, or a run's end.
  public struct Shown: Hashable, Sendable {
    public let state: Snapshot
    public let turn: Int
  }

  public static func shownAt(_ result: Result) -> Shown? {
    switch result {
    case .awaiting(let beat, let state): Shown(state: state, turn: beat.turn)
    case .ended(_, _, let state): Shown(state: state, turn: state.trace.last?.turn ?? 0)
    case .invalid: nil
    }
  }

  public static func shownAt(_ ended: Ended) -> Shown {
    Shown(state: ended.state, turn: ended.state.trace.last?.turn ?? 0)
  }

  /// What a deciding screen draws: the moves played and the pick, unless the pick ends the run, so
  /// the drawing never shows an outcome before the learner asks to see it.
  public static func shownBeforeEnd(
    _ situation: Situation, _ choices: [SituationChoice], context: Context = Context()
  ) -> Shown? {
    for count in stride(from: choices.count, through: 0, by: -1) {
      if case .awaiting(let beat, let state) = run(
        situation, Array(choices.prefix(count)), context: context)
      {
        return Shown(state: state, turn: beat.turn)
      }
    }

    return nil
  }

  /// The situation's `drawing` view at a state: each fact at the shown turn, then the quantities,
  /// then `turn`. Nil when it has none or a mark can't be drawn.
  public static func draw(
    _ situation: Situation, _ shown: Shown, facts: [String: SituationFactValue]? = nil
  ) -> [ModelShapes.Drawn]? {
    guard case .drawing(let shapes) = situation.view else { return nil }

    var values = Dictionary(
      situation.facts.map { ($0.id, (facts?[$0.id] ?? $0.value).at(turn: shown.turn)) },
      uniquingKeysWith: { _, last in last })
    values.merge(shown.state.values) { _, quantity in quantity }
    values["turn"] = Double(shown.turn)

    return shapes.draw(values)
  }
}
