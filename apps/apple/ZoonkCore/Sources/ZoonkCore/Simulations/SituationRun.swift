import Foundation
import ZoonkWire

/// Core's situation engine (`library/simulations`), ported: the same choices give the same trace on
/// every platform, which `golden/traces.json` proves against core's reducer.
public enum SituationEngine {
  /// How close to a rounding boundary or a comparison two runs could disagree on another device.
  public static let margin = 1e-6
  private static let maxOperationsPerRun = 2000
  private static let stepTolerance = 1e-9

  public struct Rule: Hashable, Sendable {
    public let action: String
    public let slot: String
    public let trigger: String
    public let value: Double

    public init(action: String, slot: String, trigger: String, value: Double) {
      self.action = action
      self.slot = slot
      self.trigger = trigger
      self.value = value
    }
  }

  /// `starts` and `pending` come from the learner's world and replace the seed's `start`s.
  public struct Context: Hashable, Sendable {
    public var facts: [String: SituationFactValue]?
    public var pending: [Pending]?
    public var rule: Rule?
    public var starts: [String: Double]?

    public init(
      facts: [String: SituationFactValue]? = nil, pending: [Pending]? = nil, rule: Rule? = nil,
      starts: [String: Double]? = nil
    ) {
      self.facts = facts
      self.pending = pending
      self.rule = rule
      self.starts = starts
    }
  }

  public struct Pending: Hashable, Sendable {
    public let amount: Double
    public let count: Double
    public let record: String
    public var remaining: Double

    public init(amount: Double, count: Double, record: String, remaining: Double) {
      self.amount = amount
      self.count = count
      self.record = record
      self.remaining = remaining
    }
  }

  /// What the reducer reads: a lesson's situation, or a chapter case through `caseScene`.
  public struct Scene: Hashable, Sendable {
    public struct Outcome: Hashable, Sendable {
      public let id: String
      public let check: Situation.Outcome.Check?
      public let when: SituationPredicate?
    }

    public let beats: [Situation.Beat]
    public let eachTurn: Situation.EachTurn
    public let facts: [Situation.Fact]
    public let outcomes: [Outcome]
    public let quantities: [Situation.Quantity]
    public let records: [Situation.Record]
    public let ruleSlots: [Situation.RuleSlot]
    public let turns: [Situation.Turn]

    public init(_ situation: Situation) {
      beats = situation.beats
      eachTurn = situation.eachTurn
      facts = situation.facts
      outcomes = situation.outcomes.map { Outcome(id: $0.id, check: $0.check, when: $0.when) }
      quantities = situation.quantities
      records = situation.records
      ruleSlots = situation.ruleSlots
      turns = situation.turns
    }

    public init(
      beats: [Situation.Beat], outcomes: [String], quantities: [Situation.Quantity],
      turns: [Situation.Turn]
    ) {
      self.beats = beats
      eachTurn = Situation.EachTurn()
      facts = []
      self.outcomes = outcomes.map { Outcome(id: $0, check: nil, when: nil) }
      self.quantities = quantities
      records = []
      ruleSlots = []
      self.turns = turns
    }
  }

  public enum SceneResult: Hashable, Sendable {
    case awaiting(beat: Situation.Beat, state: Snapshot)
    case ended(outcome: String, outcomeTurn: Int?, state: Snapshot)
    case invalid(String)
  }

  public struct TurnTrace: Hashable, Sendable {
    public let pending: [Pending]
    public let turn: Int
    public let values: [String: Double]
  }

  public struct Change: Hashable, Sendable {
    public let from: Double
    public let quantity: String
    public let to: Double
    public let turn: Int
  }

  public struct Snapshot: Hashable, Sendable {
    public let changes: [Change]
    public let pending: [Pending]
    public let revealed: Set<String>
    public let trace: [TurnTrace]
    public let values: [String: Double]
  }

  public enum Result: Hashable, Sendable {
    case awaiting(beat: Situation.Beat, state: Snapshot)
    case ended(outcome: Situation.Outcome, outcomeTurn: Int?, state: Snapshot)
    case invalid(String)

    public var isEnded: Bool {
      if case .ended = self { true } else { false }
    }
  }

  struct RunError: Error {
    let message: String
  }

  // MARK: Running

  /// Plays a situation from its start (or the learner's world) with the learner's choices, one per
  /// beat reached, in order.
  public static func run(
    _ situation: Situation, _ choices: [SituationChoice], context: Context = Context()
  ) -> Result {
    switch run(Scene(situation), choices, context: context) {
    case .awaiting(let beat, let state): .awaiting(beat: beat, state: state)
    case .ended(let id, let turn, let state):
      if let outcome = situation.outcomes.first(where: { $0.id == id }) {
        .ended(outcome: outcome, outcomeTurn: turn, state: state)
      } else {
        .invalid("Unknown outcome \"\(id)\"")
      }
    case .invalid(let message): .invalid(message)
    }
  }

  public static func run(
    _ scene: Scene, _ choices: [SituationChoice], context: Context = Context()
  ) -> SceneResult {
    do {
      return try play(scene, choices, context: context)
    } catch {
      return .invalid(error.message)
    }
  }

  static func seededPending(_ records: [Situation.Record]) -> [Pending] {
    records.compactMap { record in
      record.start.map {
        Pending(
          amount: $0.amount, count: Double($0.count), record: record.id,
          remaining: Double($0.remaining))
      }
    }
  }

  private enum Played {
    case awaiting(Situation.Beat)
    case end(Scene.Outcome)
  }

  /// Plays this turn's beats: the beat still awaiting a choice, the outcome a move ended on, or nil.
  private static func playTurn(
    _ scene: Scene, _ choices: [SituationChoice], beatIndex: inout Int, played: inout Int,
    _ state: inout RunState, _ context: Context
  ) throws(RunError) -> Played? {
    while scene.beats.indices.contains(beatIndex), scene.beats[beatIndex].turn == state.turn {
      let beat = scene.beats[beatIndex]

      guard played < choices.count else {
        return .awaiting(beat)
      }

      let next = try playBeat(beatIndex, choices[played], scene, &state, context)
      played += 1

      switch next {
      case .next(let index): beatIndex = index
      case .end(let id):
        guard let outcome = scene.outcomes.first(where: { $0.id == id }) else {
          throw RunError(message: "Unknown outcome \"\(id)\"")
        }

        return .end(outcome)
      }
    }

    return nil
  }

  private static func play(
    _ scene: Scene, _ choices: [SituationChoice], context: Context
  ) throws(RunError) -> SceneResult {
    var state = RunState(
      pending: context.pending ?? seededPending(scene.records),
      values: Dictionary(
        scene.quantities.map { ($0.id, context.starts?[$0.id] ?? $0.start) },
        uniquingKeysWith: { first, _ in first }))
    let eachTurnOutcomes = scene.outcomes.filter { $0.check == .eachTurn }
    var beatIndex = 0
    var played = 0
    var ended: (outcome: Scene.Outcome, turn: Int)?
    var endedBy: (outcome: Scene.Outcome, turn: Int)?

    for turn in scene.turns.indices where endedBy == nil {
      state.turn = turn

      for operation in scene.eachTurn.start {
        _ = try apply(operation, scene, &state, context)
      }

      let result = try playTurn(
        scene, choices, beatIndex: &beatIndex, played: &played, &state, context)

      if case .awaiting(let beat) = result {
        return .awaiting(beat: beat, state: state.snapshot)
      }

      try applyPending(scene, &state)

      for operation in scene.eachTurn.end {
        _ = try apply(operation, scene, &state, context)
      }

      state.trace.append(TurnTrace(pending: state.pending, turn: turn, values: state.values))

      if ended == nil {
        let scope = scopeOf(scene, state, context)
        if let outcome = try firstOutcome(eachTurnOutcomes, scope) {
          ended = (outcome, turn)
        }
      }

      if case .end(let outcome) = result {
        endedBy = (outcome, turn)
      }
    }

    if played < choices.count {
      throw RunError(message: "\(choices.count - played) choice(s) left over")
    }

    let settled = ended ?? endedBy
    let outcome: Scene.Outcome?
    if let settled {
      outcome = settled.outcome
    } else {
      let scope = scopeOf(scene, state, context)
      outcome = try firstOutcome(scene.outcomes.filter { $0.check == .end }, scope)
    }

    guard let outcome else {
      throw RunError(message: "The run ends in no outcome")
    }

    return .ended(outcome: outcome.id, outcomeTurn: settled?.turn, state: state.snapshot)
  }

  private struct RunState {
    var changes: [Change] = []
    var operations = 0
    var pending: [Pending]
    var revealed: Set<String> = []
    var trace: [TurnTrace] = []
    var turn = 0
    var values: [String: Double]

    var snapshot: Snapshot {
      Snapshot(
        changes: changes, pending: pending, revealed: revealed, trace: trace, values: values)
    }
  }

  private static func firstOutcome(
    _ outcomes: [Scene.Outcome], _ scope: [String: Double]
  ) throws(RunError) -> Scene.Outcome? {
    for outcome in outcomes {
      guard let when = outcome.when else { return outcome }
      if try holds(when, scope) { return outcome }
    }

    return nil
  }

  private static func quantity(_ situation: Scene, _ id: String) throws(RunError)
    -> Situation.Quantity
  {
    guard let quantity = situation.quantities.first(where: { $0.id == id }) else {
      throw RunError(message: "Unknown quantity \"\(id)\"")
    }

    return quantity
  }

  private static func write(
    _ situation: Scene, _ state: inout RunState, _ id: String, _ next: Double
  ) throws(RunError) {
    _ = try quantity(situation, id)
    let from = state.values[id] ?? 0

    if next != from {
      state.changes.append(Change(from: from, quantity: id, to: next, turn: state.turn))
    }

    state.values[id] = next
  }

  private static func amount(
    _ situation: Scene, _ quantityId: String, _ source: String, _ scope: [String: Double]
  ) throws(RunError) -> Double {
    toUnit(try evaluate(source, scope), try quantity(situation, quantityId).unit)
  }

  /// Where a move sends the run: a later beat, or its end with an outcome.
  private enum Jump {
    case beat(String)
    case outcome(String)
  }

  private enum Next {
    case next(Int)
    case end(String)
  }

  private static func apply(
    _ operation: SituationOperation, _ situation: Scene, _ state: inout RunState,
    _ context: Context, extra: [String: Double] = [:]
  ) throws(RunError) -> Jump? {
    state.operations += 1

    if state.operations > maxOperationsPerRun {
      throw RunError(message: "The run doesn't end")
    }

    let scope = scopeOf(situation, state, context, extra: extra)

    if let when = operation.when, !(try holds(when, scope)) {
      return nil
    }

    switch operation.kind {
    case .set(let id, let value):
      try write(situation, &state, id, try amount(situation, id, value, scope))
    case .add(let id, let source):
      let added = try amount(situation, id, source, scope)
      try write(situation, &state, id, (state.values[id] ?? 0) + added)
    case .transfer(let from, let to, let source):
      let moved = try amount(situation, from, source, scope)
      try write(situation, &state, from, (state.values[from] ?? 0) - moved)
      try write(situation, &state, to, (state.values[to] ?? 0) + moved)
    case .schedule(let recordId, let source, let countSource):
      guard let record = situation.records.first(where: { $0.id == recordId }) else {
        throw RunError(message: "Unknown record \"\(recordId)\"")
      }

      let each = try amount(situation, record.target, source, scope)
      let count = toUnit(try evaluate(countSource, scope), .count)
      state.pending.append(Pending(amount: each, count: count, record: record.id, remaining: count))
    case .reveal(let fact):
      state.revealed.insert(fact)
    case .goto(let beat):
      return .beat(beat)
    case .end(let outcome):
      return .outcome(outcome)
    }

    return nil
  }

  /// Each pending record adds its amount to its quantity once a turn, then counts down.
  private static func applyPending(_ situation: Scene, _ state: inout RunState)
    throws(RunError)
  {
    for index in state.pending.indices {
      let item = state.pending[index]

      guard let record = situation.records.first(where: { $0.id == item.record }) else {
        continue
      }

      try write(situation, &state, record.target, (state.values[record.target] ?? 0) + item.amount)
      state.pending[index].remaining -= 1
    }

    state.pending = state.pending.filter { $0.remaining > 0 }
  }

  private static func inputValues(_ move: Situation.Move, _ choice: SituationChoice)
    throws(RunError) -> [String: Double]
  {
    if let unknown = choice.inputs.keys.sorted().first(where: { key in
      !move.inputs.contains { $0.id == key }
    }) {
      throw RunError(message: "Move \"\(move.id)\" has no input \"\(unknown)\"")
    }

    var values: [String: Double] = [:]

    for input in move.inputs {
      let value = choice.inputs[input.id] ?? input.start

      guard value >= input.min, value <= input.max,
        isOnSteps(value, min: input.min, step: input.step)
      else {
        throw RunError(message: "Input \"\(input.id)\" can't be \(value)")
      }

      values[input.id] = value
    }

    return values
  }

  private static func applyRule(
    _ move: Situation.Move, _ situation: Scene, _ state: inout RunState, _ context: Context
  ) throws(RunError) {
    guard let rule = context.rule else { return }

    let slot = situation.ruleSlots.first { $0.id == rule.slot }

    guard let trigger = slot?.triggers.first(where: { $0.id == rule.trigger }),
      let action = slot?.actions.first(where: { $0.id == rule.action })
    else {
      throw RunError(message: "The rule names no slot, trigger or action")
    }

    let input = action.input

    guard rule.value >= input.min, rule.value <= input.max,
      isOnSteps(rule.value, min: input.min, step: input.step)
    else {
      throw RunError(message: "The rule's amount can't be \(rule.value)")
    }

    if trigger.move == move.id {
      for operation in action.ops {
        _ = try apply(operation, situation, &state, context, extra: [input.id: rule.value])
      }
    }
  }

  /// Plays one move, then the learner's rule if the move triggers it.
  private static func playBeat(
    _ beatIndex: Int, _ choice: SituationChoice, _ situation: Scene, _ state: inout RunState,
    _ context: Context
  ) throws(RunError) -> Next {
    let beat = situation.beats[beatIndex]

    guard choice.beat == beat.id else {
      throw RunError(message: "Expected a choice for beat \"\(beat.id)\", got \"\(choice.beat)\"")
    }

    guard let move = beat.moves.first(where: { $0.id == choice.move }) else {
      throw RunError(message: "Beat \"\(beat.id)\" has no move \"\(choice.move)\"")
    }

    let extra = try inputValues(move, choice)
    var jump: Jump?

    for operation in move.ops {
      if let next = try apply(operation, situation, &state, context, extra: extra) {
        jump = next
      }
    }

    try applyRule(move, situation, &state, context)

    switch jump {
    case nil: return .next(beatIndex + 1)
    case .outcome(let id): return .end(id)
    case .beat(let id): return .next(situation.beats.firstIndex { $0.id == id } ?? -1)
    }
  }

  // MARK: Values

  private static func evaluate(_ source: String, _ scope: [String: Double]) throws(RunError)
    -> Double
  {
    guard let parsed = try? ActivityExpression.parse(source) else {
      throw RunError(message: "Formula \"\(source)\" doesn't read")
    }

    guard let value = parsed.evaluate(variables: scope) else {
      throw RunError(message: "Formula \"\(source)\" is not a finite number for these values")
    }

    return value
  }

  /// Half-even to the unit: 0.5 → 0, 1.5 → 2, 2.5 → 2, −2.5 → −2.
  static func roundHalfEven(_ value: Double) -> Double {
    let floor = value.rounded(.down)
    let fraction = value - floor

    if fraction < 0.5 {
      return floor
    }

    if fraction > 0.5 {
      return floor + 1
    }

    return floor.truncatingRemainder(dividingBy: 2) == 0 ? floor : floor + 1
  }

  /// Money and counts are whole units, rounded half-even; a measure stays real.
  static func toUnit(_ raw: Double, _ unit: SituationUnit) -> Double {
    if case .measure = unit {
      return raw
    }

    return roundHalfEven(raw) + 0
  }

  public static func isOnSteps(_ value: Double, min: Double, step: Double) -> Bool {
    let steps = (value - min) / step
    return abs(steps - steps.rounded(.toNearestOrAwayFromZero)) <= stepTolerance
  }

  /// What a formula reads: facts at this turn, quantities now, move inputs, and `turn`.
  private static func scopeOf(
    _ situation: Scene, _ state: RunState, _ context: Context, extra: [String: Double] = [:]
  ) -> [String: Double] {
    var scope: [String: Double] = [:]

    for fact in situation.facts {
      scope[fact.id] = (context.facts?[fact.id] ?? fact.value).at(turn: state.turn)
    }

    scope.merge(state.values) { $1 }
    scope.merge(extra) { $1 }
    scope["turn"] = Double(state.turn)
    return scope
  }

  /// Every part is evaluated, so the result never depends on which part decides first.
  private static func holds(_ predicate: SituationPredicate, _ scope: [String: Double])
    throws(RunError) -> Bool
  {
    switch predicate {
    case .all(let parts):
      var results: [Bool] = []
      for part in parts { results.append(try holds(part, scope)) }
      return results.allSatisfy { $0 }
    case .any(let parts):
      var results: [Bool] = []
      for part in parts { results.append(try holds(part, scope)) }
      return results.contains(true)
    case .compare(let leftSource, let op, let rightSource):
      let left = try evaluate(leftSource, scope)
      let right = try evaluate(rightSource, scope)

      switch op {
      case .eq: return left == right
      case .gt: return left > right
      case .gte: return left >= right
      case .lt: return left < right
      case .lte: return left <= right
      }
    }
  }

  // MARK: Choices

  /// The default choice at a beat: its first move with every input at its start.
  private static func defaultChoice(_ beat: Situation.Beat) -> SituationChoice {
    SituationChoice(beat: beat.id, move: beat.moves.first?.id ?? "")
  }

  /// Fills in a whole run: each beat reached takes the preferred choice for it, else the fallback's,
  /// else its first move. The way back uses it when a changed move leads to beats the learner skipped.
  public static func completeChoices(
    _ situation: Situation, preferred: [SituationChoice], fallback: [SituationChoice],
    context: Context = Context()
  ) -> [SituationChoice] {
    var choices: [SituationChoice] = []

    for _ in 0...situation.beats.count {
      guard case .awaiting(let beat, _) = run(situation, choices, context: context) else {
        return choices
      }

      choices.append(
        preferred.first { $0.beat == beat.id } ?? fallback.first { $0.beat == beat.id }
          ?? defaultChoice(beat))
    }

    return choices
  }
}
