import Foundation

public struct FormulaModelFields: Decodable, Hashable, Sendable {
  public struct Position: Decodable, Hashable, Sendable {
    public let label: String
    public let value: Double
  }

  public enum Control: String, Decodable, Hashable, Sendable {
    case stepper, answer
  }

  public struct Variable: Decodable, Hashable, Sendable {
    public let name: String
    public let label: String
    public let choices: [Position]?
    public let control: Control?
    public let initial: Double
    public let min: Double
    public let max: Double
    public let step: Double
    public let unit: String?
  }

  public struct Output: Decodable, Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    public let states: [Position]?
    public let formula: String
    public let unit: String?
  }

  public struct Event: Decodable, Hashable, Sendable {
    public let name: String
    public let label: String
  }

  public struct Plot: Decodable, Hashable, Sendable {
    public let x: String
    public let y: String
  }

  public let variables: [Variable]
  public let outputs: [Output]
  public let events: [Event]?
  public let plot: Plot?
  public let compareAt: Double?
  public let title: String?
  public let shapes: ModelShapes?

  public var startingValues: [String: Double] {
    Dictionary(uniqueKeysWithValues: variables.map { ($0.name, $0.initial) })
  }

  public var eventsOff: [String: Double] {
    Dictionary(uniqueKeysWithValues: (events ?? []).map { ($0.name, 0) })
  }

  /// A check's inputs are where its expected answer was worked out, the last value of a repeated
  /// name winning, as in core. A model opened with its numeric answer starts there, so the expected
  /// point sits on the drawn curve.
  public func start(at inputs: [ActivityCheck.Input]) -> (
    sliders: [String: Double], events: [String: Double]
  ) {
    let given = Dictionary(inputs.map { ($0.name, $0.value) }) { _, last in last }

    return (
      Dictionary(uniqueKeysWithValues: variables.map { ($0.name, given[$0.name] ?? $0.initial) }),
      Dictionary(uniqueKeysWithValues: (events ?? []).map { ($0.name, given[$0.name] ?? 0) })
    )
  }

  /// Where a model opens: at the check's inputs only once its screen is checked, so the expected
  /// point sits on the curve. An answer alone says nothing: a model made again before Check (a fold,
  /// a rotation) that opened there would read out the expected value.
  public func opening(check: ActivityCheck?, phase: ActivityPhase) -> (
    sliders: [String: Double], events: [String: Double]
  ) {
    guard case .checked = phase, case .numeric(_, _, _, _, _, let inputs?, _) = check else {
      return start(at: [])
    }

    return start(at: inputs)
  }

  /// The slider the chart sweeps: the plot's x, or the first slider.
  public var axis: Variable? {
    variables.first { $0.name == plot?.x } ?? variables.first
  }

  /// Mirrors core's `computeOutput`. Nil when an input isn't a slider within its range.
  public func value(output id: String?, inputs: [String: Double]) -> Double? {
    let outputId = id ?? plot?.y ?? outputs.first?.id

    guard let output = outputs.first(where: { $0.id == outputId }) else {
      return nil
    }

    let fixed = eventsOff
    var values = fixed

    for (name, value) in inputs where fixed[name] != nil {
      values[name] = value
    }

    let sliderInputs = inputs.filter { fixed[$0.key] == nil }
    let isReachable = sliderInputs.allSatisfy { name, value in
      variables.first { $0.name == name }.map { value >= $0.min && value <= $0.max } ?? false
    }

    guard isReachable else {
      return nil
    }

    values.merge(startingValues) { _, start in start }
    values.merge(sliderInputs) { _, input in input }

    return ActivityExpression.evaluate(output.formula, variables: values)
  }
}

/// Mirrors main's `formula-model-view.ts`.
public struct FormulaModelView {
  public enum BaselineKind {
    case start, whatIf
  }

  public struct Baseline {
    public let kind: BaselineKind
    public let values: [String: Double]
  }

  public struct Readout: Identifiable {
    public let id: String
    public let label: String
    public let value: String
    public let note: String?
    public let isPrimary: Bool

    public init(id: String, label: String, value: String, note: String?, isPrimary: Bool) {
      self.id = id
      self.label = label
      self.value = value
      self.note = note
      self.isPrimary = isPrimary
    }
  }

  public let fields: FormulaModelFields
  public let axis: FormulaModelFields.Variable
  public let charted: FormulaModelFields.Output
  public let sliders: [String: Double]
  public let events: [String: Double]

  public init(
    fields: FormulaModelFields, axis: FormulaModelFields.Variable,
    charted: FormulaModelFields.Output, sliders: [String: Double], events: [String: Double]
  ) {
    self.fields = fields
    self.axis = axis
    self.charted = charted
    self.sliders = sliders
    self.events = events
  }

  public var now: [String: Double] { sliders.merging(events) { _, event in event } }
  public var x: Double { sliders[axis.name] ?? axis.initial }

  public func outputAt(_ output: FormulaModelFields.Output, _ values: [String: Double]) -> Double? {
    fields.value(output: output.id, inputs: values)
  }

  public func curve(_ values: [String: Double]) -> [(x: Double, y: Double)] {
    let samples = 64

    return (0...samples).compactMap { index in
      let x = axis.min + (axis.max - axis.min) * Double(index) / Double(samples)
      var at = values
      at[axis.name] = x
      return ActivityExpression.evaluate(charted.formula, variables: at).map { (x, $0) }
    }
  }

  /// Before the what-ifs switched on, or where the sliders started once another slider moved.
  public var baseline: Baseline? {
    if events.values.contains(1) {
      return Baseline(kind: .whatIf, values: sliders.merging(fields.eventsOff) { _, off in off })
    }

    let othersMoved = fields.variables.contains {
      $0.name != axis.name && sliders[$0.name] != $0.initial
    }

    return othersMoved
      ? Baseline(kind: .start, values: fields.startingValues.merging(events) { _, event in event })
      : nil
  }

  /// The readouts compare with the start as soon as any slider moved, the chart's own included.
  public var readoutBaseline: Baseline? {
    if let baseline, baseline.kind == .whatIf {
      return baseline
    }

    let moved = fields.variables.contains { sliders[$0.name] != $0.initial }

    return moved
      ? Baseline(kind: .start, values: fields.startingValues.merging(events) { _, event in event })
      : nil
  }

  public var chartedNow: Double? { outputAt(charted, now) }

  /// After a miss, the slider stop nearest the learner's whose reading the check accepts, the lower
  /// one on a tie, with every other control where the learner left it. None for a right answer, a
  /// revealed solution (no verdict) or when no stop passes.
  public func practiceTarget(verdict: Bool?, accepts: (Double) -> Bool) -> (x: Double, y: Double)? {
    guard verdict == false else {
      return nil
    }

    let stops = Int(((axis.max - axis.min) / axis.step).rounded())

    return (0...stops).compactMap { index -> (x: Double, y: Double)? in
      let stop = min(axis.min + Double(index) * axis.step, axis.max)
      var values = now
      values[axis.name] = stop

      return outputAt(charted, values).flatMap { accepts($0) ? (stop, $0) : nil }
    }
    .min { abs($0.x - x) < abs($1.x - x) }
  }

  public var chartedBefore: Double? {
    baseline.flatMap { baseline in
      var values = baseline.values
      values[axis.name] = x
      return outputAt(charted, values)
    }
  }

  /// Main's `Change`: how far a readout moved, with the decimals both readouts show and never
  /// fewer than its own size needs.
  public struct ShownChange: Equatable {
    public let amount: Double
    public let digits: Int

    public func label(unit: String?, locale: Locale) -> String {
      ActivityNumberFormat.format(amount, unit: unit, signed: true, digits: digits, locale: locale)
    }
  }

  public var delta: ShownChange? {
    baseline?.kind == .whatIf ? shownChange(charted, chartedNow, chartedBefore) : nil
  }

  public func shownChange(
    _ output: FormulaModelFields.Output, _ value: Double?, _ before: Double?
  )
    -> ShownChange?
  {
    guard let value, let before else {
      return nil
    }

    let unit = output.unit
    let amount =
      ActivityNumberFormat.roundedForDisplay(value, unit: unit)
      - ActivityNumberFormat.roundedForDisplay(before, unit: unit)
    let shared = min(
      ActivityNumberFormat.displayDigits(value, unit: unit),
      ActivityNumberFormat.displayDigits(before, unit: unit))

    return amount == 0
      ? nil
      : ShownChange(
        amount: amount,
        digits: max(ActivityNumberFormat.displayDigits(amount, unit: unit), shared))
  }

  public struct Change {
    public let before: Double
    public let now: Double
    public let label: String?

    public init(before: Double, now: Double, label: String?) {
      self.before = before
      self.now = now
      self.label = label
    }
  }

  /// Left out under 1/11 of the chart's height, as on the web, where the dots would cover it. Once
  /// checked, the right answer's label takes the change label's place; the readouts still say it.
  public func change(in domain: ClosedRange<Double>, showsAnswer: Bool, locale: Locale) -> Change? {
    guard let delta, abs(delta.amount) >= (domain.upperBound - domain.lowerBound) / 11,
      let before = chartedBefore, let now = chartedNow
    else {
      return nil
    }

    return Change(
      before: before, now: now,
      label: showsAnswer ? nil : delta.label(unit: charted.unit, locale: locale))
  }

  public var compared: (x: Double, y: Double)? {
    guard let compareAt = fields.compareAt else {
      return nil
    }

    var values = now
    values[axis.name] = compareAt
    return outputAt(charted, values).map { (compareAt, $0) }
  }

  /// One scale for every curve the learner can reach by flipping what-ifs.
  public var yDomain: ClosedRange<Double> {
    let combinations = (fields.events ?? []).reduce([[String: Double]()]) { combinations, event in
      combinations.flatMap {
        [$0.merging([event.name: 0]) { $1 }, $0.merging([event.name: 1]) { $1 }]
      }
    }

    let curves =
      combinations.map { curve(sliders.merging($0) { $1 }) }
      + [baseline.map { curve($0.values) } ?? []]

    return ChartsMath.niceDomain(curves.flatMap { $0.map(\.y) })
  }

  public var activeLabels: [String] {
    (fields.events ?? []).filter { events[$0.name] == 1 }.map(\.label)
  }
}
