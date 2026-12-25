import Foundation

public struct BalanceFields: Decodable, Hashable, Sendable {
  public struct Equation: Decodable, Hashable, Sendable {
    public let left: String
    public let right: String
  }

  public struct Step: Decodable, Hashable, Sendable {
    public let left: String
    public let right: String
    public let move: String
  }

  public struct Hint: Decodable, Hashable, Sendable {
    public let hint: String
    public let move: String
  }

  public struct Object: Decodable, Hashable, Sendable {
    public let label: String
    public let symbol: String
  }

  public let equation: Equation
  public let hints: [Hint]
  public let objects: [Object]
  public let steps: [Step]
  public let variable: String

  public var unknown: Object {
    objects.first { $0.symbol == variable } ?? Object(label: variable, symbol: variable)
  }

  public var unit: Object {
    objects.first { $0.symbol != variable } ?? Object(label: "1", symbol: "1")
  }
}

/// Mirrors main's `balance-model.ts`.
public enum BalanceModel {
  public struct Pan: Codable, Hashable, Sendable {
    public var units: Double
    public var x: Double

    public init(units: Double, x: Double) {
      self.units = units
      self.x = x
    }
  }

  public struct State: Codable, Hashable, Sendable {
    public var left: Pan
    public var right: Pan

    public init(left: Pan, right: Pan) {
      self.left = left
      self.right = right
    }
  }

  public enum Side {
    case left, right
  }

  public enum Move: Hashable {
    case takeX(Side)
    case takeUnit(Side)
    case split(Int)
  }

  private static let slack = 1e-9

  /// Reads a linear side like `4*x + 1` as 4 unknowns and 1 unit; nil when it isn't linear.
  public static func pan(_ expression: String, variable: String) -> Pan? {
    let values = [0.0, 1, 2].map {
      ActivityExpression.evaluate(expression, variables: [variable: $0])
    }

    guard let atZero = values[0], let atOne = values[1], let atTwo = values[2] else {
      return nil
    }

    let slope = atOne - atZero
    return abs(atTwo - (atZero + 2 * slope)) < slack ? Pan(units: atZero, x: slope) : nil
  }

  public static func parse(left: String, right: String, variable: String) -> State? {
    guard let left = pan(left, variable: variable), let right = pan(right, variable: variable)
    else {
      return nil
    }

    return State(left: left, right: right)
  }

  public static func solve(_ state: State) -> Double? {
    let slope = state.left.x - state.right.x
    return abs(slope) < slack ? nil : (state.right.units - state.left.units) / slope
  }

  private static func isCountable(_ value: Double, max: Double) -> Bool {
    value.rounded() == value && value >= 0 && value <= max
  }

  /// Whole, non-negative counts that fit on a pan and a bag weighing more than nothing; anything
  /// else is solved in symbols instead.
  public static func canDrawBlocks(_ state: State, solution: Double?) -> Bool {
    guard let solution, solution > 0 else {
      return false
    }

    let pans = [state.left, state.right]

    return pans.allSatisfy { isCountable($0.x, max: 6) && isCountable($0.units, max: 12) }
      && pans.contains { $0.x > 0 }
  }

  /// How far the beam tips, in degrees: positive when the right pan is heavier.
  public static func tilt(_ state: State, solution: Double) -> Double {
    let left = state.left.x * solution + state.left.units
    let right = state.right.x * solution + state.right.units
    let heavier = max(left, right)

    guard heavier > 0, abs(right - left) >= slack else {
      return 0
    }

    return (right - left) / heavier * 9
  }

  public static func splitGroups(_ state: State) -> Int? {
    let (bags, blocks) = state.left.x > 0 ? (state.left, state.right) : (state.right, state.left)
    return bags.x > 1 && bags.units == 0 && blocks.x == 0 ? Int(bags.x) : nil
  }

  public static func apply(_ move: Move, to state: State) -> State {
    var next = state

    func take(_ pan: inout Pan, _ key: WritableKeyPath<Pan, Double>) {
      if pan[keyPath: key] > 0 {
        pan[keyPath: key] -= min(pan[keyPath: key], 1)
      }
    }

    switch move {
    case .split(let groups):
      let divide = { (pan: Pan) in Pan(units: pan.units / Double(groups), x: pan.x / Double(groups))
      }
      next = State(left: divide(state.left), right: divide(state.right))
    case .takeX(.left): take(&next.left, \.x)
    case .takeX(.right): take(&next.right, \.x)
    case .takeUnit(.left): take(&next.left, \.units)
    case .takeUnit(.right): take(&next.right, \.units)
    }

    return next
  }

  /// One bag alone against only blocks: the blocks' weight is the learner's answer.
  public static func isolatedValue(_ state: State) -> Double? {
    if state.left.x == 1 && state.left.units == 0 && state.right.x == 0 {
      return state.right.units
    }

    return state.right.x == 1 && state.right.units == 0 && state.left.x == 0
      ? state.left.units : nil
  }

  private static func samePan(_ first: Pan, _ second: Pan) -> Bool {
    abs(first.x - second.x) < slack && abs(first.units - second.units) < slack
  }

  private static func matches(_ state: State, _ step: State) -> Bool {
    (samePan(state.left, step.left) && samePan(state.right, step.right))
      || (samePan(state.left, step.right) && samePan(state.right, step.left))
  }

  /// How many written steps the learner has reached, in order; reaching the answer counts them all.
  public static func reachedSteps(
    current: State, history: [State], solution: Double, steps: [State?]
  )
    -> Int
  {
    if let isolated = isolatedValue(current), abs(isolated - solution) < slack {
      return steps.count
    }

    let visited = history + [current]

    return steps.enumerated().reduce(0) { reached, item in
      guard reached == item.offset, let step = item.element,
        visited.contains(where: { matches($0, step) })
      else {
        return reached
      }

      return reached + 1
    }
  }

  public static func text(_ pan: Pan, symbol: String, format: (Double) -> String) -> String {
    guard pan.x != 0 else {
      return format(pan.units)
    }

    let coefficient =
      switch pan.x {
      case 1: ""
      case -1: "\u{2212}"
      default: format(pan.x)
      }
    let unknown = coefficient + symbol

    guard pan.units != 0 else {
      return unknown
    }

    return "\(unknown) \(pan.units < 0 ? "\u{2212}" : "+") \(format(abs(pan.units)))"
  }

  /// The next step's move among the written wrong moves, in a stable order that varies by step.
  public static func moveChoices(next: String, wrongMoves: [String], index: Int) -> [String] {
    let moves = [next] + wrongMoves.filter { $0 != next }
    let shift = index % moves.count
    return Array(moves[shift...] + moves[..<shift])
  }
}
