import Foundation
import ZoonkWire

/// Why the learner's run ended as it did, claimed only when replay proves it. `caused`: swapping
/// that one beat's choice for the sound path's turns the bite into a safe end. `protected`: the
/// learner avoided the bite; `beat` is where the tempting path would have taken it. `unproven`: no
/// single swap changes the end, so a screen shows what changed and claims no cause.
public enum SituationCause: Hashable, Sendable {
  case caused(beat: String, sound: SituationChoice)
  case protected(beat: String)
  case unproven(beat: String)

  public var beat: String {
    switch self {
    case .caused(let beat, _), .protected(let beat), .unproven(let beat): beat
    }
  }
}

/// Core's `situation-replay`, `situation-readings` and `situation-carry`.
extension SituationEngine {
  public struct Ended: Hashable, Sendable {
    public let outcome: Situation.Outcome
    public let outcomeTurn: Int?
    public let state: Snapshot
  }

  public static func ended(
    _ situation: Situation, _ choices: [SituationChoice], context: Context = Context()
  ) -> Ended? {
    guard case .ended(let outcome, let turn, let state) = run(situation, choices, context: context)
    else {
      return nil
    }

    return Ended(outcome: outcome, outcomeTurn: turn, state: state)
  }

  /// Two choices match when they pick one move with the same value for each input, defaults included.
  static func sameChoice(_ situation: Situation, _ left: SituationChoice, _ right: SituationChoice)
    -> Bool
  {
    guard left.beat == right.beat, left.move == right.move,
      let move = situation.beats.first(where: { $0.id == left.beat })?.moves.first(where: {
        $0.id == left.move
      })
    else {
      return false
    }

    return move.inputs.allSatisfy {
      (left.inputs[$0.id] ?? $0.start) == (right.inputs[$0.id] ?? $0.start)
    }
  }

  private static func taggedBeat(_ situation: Situation) -> String {
    situation.paths.tempting.first { $0.tagged == true }?.beat ?? situation.beats.first?.id ?? ""
  }

  public static func findCause(
    _ situation: Situation, _ choices: [SituationChoice], context: Context = Context()
  ) -> SituationCause? {
    guard let run = ended(situation, choices, context: context) else {
      return nil
    }

    if run.outcome.kind != .bite {
      return .protected(beat: taggedBeat(situation))
    }

    for (index, choice) in choices.enumerated() {
      guard let sound = situation.paths.sound.first(where: { $0.beat == choice.beat }),
        !sameChoice(situation, sound, choice)
      else {
        continue
      }

      var replaced = choices
      replaced[index] = sound

      let swapped = completeChoices(
        situation, preferred: replaced, fallback: situation.paths.sound, context: context)

      if let result = ended(situation, swapped, context: context), result.outcome.kind != .bite {
        return .caused(beat: choice.beat, sound: sound)
      }
    }

    return .unproven(beat: taggedBeat(situation))
  }

  /// The way back's new run: the learner's own choices with one beat changed.
  public static func replaceChoice(
    _ situation: Situation, _ choices: [SituationChoice], with changed: SituationChoice,
    context: Context = Context()
  ) -> [SituationChoice] {
    let preferred = [changed] + choices.filter { $0.beat != changed.beat }
    return completeChoices(
      situation, preferred: preferred, fallback: situation.paths.sound, context: context)
  }

  public struct TwistGrade: Hashable, Sendable {
    /// Predict: the option whose value the run reads. Plan: nil, since several plans pass.
    public let correctOptionId: String?
    public let isCorrect: Bool
    public let outcomeId: String?
  }

  /// Grades a twist on the situation's seeded state with the twist's facts, never on carried values.
  public static func gradeTwist(
    _ situation: Situation, twistId: String, choices: [SituationChoice]? = nil,
    optionId: String? = nil
  ) -> TwistGrade? {
    guard let twist = situation.twists.first(where: { $0.id == twistId }) else {
      return nil
    }

    let context = Context(facts: twist.facts)

    switch twist {
    case .plan(let plan):
      guard let choices, let run = ended(situation, choices, context: context) else {
        return nil
      }

      return TwistGrade(
        correctOptionId: nil, isCorrect: plan.accept.contains(run.outcome.id),
        outcomeId: run.outcome.id)
    case .predict(let predict):
      let run = ended(situation, predict.choices, context: context)
      let value = run.flatMap { readValue(situation, $0.state, readingId: predict.reading) }
      let correct = value.flatMap { value in
        predict.options.first { sameValue($0.value, value) }
      }

      guard let correct, let optionId, predict.options.contains(where: { $0.id == optionId })
      else {
        return nil
      }

      return TwistGrade(
        correctOptionId: correct.id, isCorrect: correct.id == optionId,
        outcomeId: run?.outcome.id)
    }
  }

  // MARK: Readings

  /// A reading's value after its turn (or at the end); nil when the run didn't get there.
  public static func readValue(_ situation: Situation, _ state: Snapshot, readingId: String)
    -> Double?
  {
    guard let reading = situation.readings.first(where: { $0.id == readingId }) else {
      return nil
    }

    let values =
      reading.turn.map { turn in state.trace.indices.contains(turn) ? state.trace[turn].values : nil
      }
      ?? state.values
    return values?[reading.quantity]
  }

  /// Whole units match exactly; a measure matches within the margin, never by equality.
  public static func sameValue(_ left: Double, _ right: Double) -> Bool {
    if left == left.rounded(), right == right.rounded() {
      return left == right
    }

    return abs(left - right) <= margin * max(1, abs(left), abs(right))
  }

  public static func unit(_ situation: Situation, quantity: String) -> SituationUnit {
    situation.quantities.first { $0.id == quantity }?.unit ?? .count
  }

  /// "R$ 30", "12", "2.1 eV": what a value reads in the learner's language.
  public static func format(_ value: Double, unit: SituationUnit, locale: Locale) -> String {
    switch unit {
    case .money(let currency, let minorDigits):
      let amount = value / pow(10, Double(minorDigits))
      let digits = amount == amount.rounded() ? 0 : minorDigits
      return amount.formatted(
        .currency(code: currency).locale(locale).precision(.fractionLength(digits)))
    case .count:
      return value.formatted(.number.locale(locale))
    case .measure(let decimals, let symbol):
      let number = value.formatted(.number.locale(locale).precision(.fractionLength(0...decimals)))
      return symbol.isEmpty ? number : "\(number)\u{00A0}\(symbol)"
    }
  }

  /// A reading as a learner reads it: "falta R$ 30" below zero when the situation words it so.
  public static func format(
    _ situation: Situation, reading: Situation.Reading, value: Double, locale: Locale
  ) -> String {
    let unit = unit(situation, quantity: reading.quantity)

    if value < 0, let negative = reading.negative {
      return negative.replacingOccurrences(
        of: "{value}", with: format(-value, unit: unit, locale: locale))
    }

    return format(value, unit: unit, locale: locale)
  }

  /// An outcome's words with the run's numbers: `{turn}` is the turn it happened, `{name}` a quantity
  /// or fact as it stood after that turn. Code fills every number, so the words can't drift from it.
  public static func fill(
    _ text: String, situation: Situation, state: Snapshot, turn: Int?,
    facts: [String: SituationFactValue]? = nil, locale: Locale
  ) -> String {
    let at = turn ?? situation.turns.count - 1
    let values =
      turn.map { state.trace.indices.contains($0) ? state.trace[$0].values : state.values }
      ?? state.values

    let filled = text.replacing(/\{([A-Za-z_]\w*)\}/) { match -> String in
      let name = String(match.output.1)
      let whole = String(match.output.0)

      if name == "turn" {
        return situation.turns.indices.contains(at) ? situation.turns[at].name : whole
      }

      if let quantity = situation.quantities.first(where: { $0.id == name }) {
        return format(values[name] ?? 0, unit: quantity.unit, locale: locale)
      }

      guard let fact = situation.facts.first(where: { $0.id == name }) else {
        return whole
      }

      let value: Double =
        switch facts?[name] ?? fact.value {
        case .one(let value): value
        case .perTurn(let values): values.indices.contains(at) ? values[at] : 0
        }

      return format(value, unit: fact.unit, locale: locale)
    }

    guard let first = filled.first else { return filled }
    return String(first).uppercased(with: locale) + filled.dropFirst()
  }

  // MARK: Carry

  /// What a lesson starts from in the learner's world: the values and running records it carries.
  public struct CarriedWorld: Hashable, Sendable {
    public let pending: [Pending]
    public let values: [String: Double]

    public init(pending: [Pending], values: [String: Double]) {
      self.pending = pending
      self.values = values
    }
  }

  /// What a situation starts from in the learner's world. Only declared, stepped values and records
  /// cross over, so every start is one the validator proved; anything else takes the seed, and a
  /// record the world no longer runs stays off.
  public static func carriedContext(_ situation: Situation, world: CarriedWorld?) -> Context {
    guard let world else { return Context() }

    var starts: [String: Double] = [:]

    for quantity in situation.quantities {
      guard let carry = quantity.carry, let value = world.values[quantity.id], value >= carry.min,
        value <= carry.max, isOnSteps(value, min: carry.min, step: carry.step)
      else {
        continue
      }

      starts[quantity.id] = value
    }

    let seeds = seededPending(situation.records)

    let pending = situation.records.flatMap { record -> [Pending] in
      guard let carry = record.carry else {
        return seeds.filter { $0.record == record.id }
      }

      let entries = world.pending.filter { $0.record == record.id }

      guard entries.count == 1, let entry = entries.first, entry.amount >= carry.amount.min,
        entry.amount <= carry.amount.max,
        isOnSteps(entry.amount, min: carry.amount.min, step: carry.amount.step),
        entry.remaining >= 1, entry.remaining <= Double(carry.maxRemaining),
        entry.remaining <= entry.count, entry.count <= Double(record.maxCount)
      else {
        return []
      }

      return [entry]
    }

    return Context(pending: pending, starts: starts)
  }
}
