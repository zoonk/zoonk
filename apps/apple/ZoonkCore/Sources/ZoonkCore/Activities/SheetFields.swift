import Foundation

extension ActivityAnswer {
  public static func controls(_ inputs: [String: Double]) -> Self {
    Self(
      value: .object([
        "kind": .string("inputs"),
        "inputs": .array(
          inputs.keys.sorted().map {
            .object(["name": .string($0), "value": .number(inputs[$0] ?? 0)])
          }),
      ]))
  }

  public var positions: [String: Double]? {
    guard kind == "inputs", let items = try? value["inputs"]?.decode(as: [ActivityCheck.Input].self)
    else { return nil }
    let values = Dictionary(items.map { ($0.name, $0.value) }, uniquingKeysWith: { a, _ in a })
    return values.count == items.count ? values : nil
  }
}

public struct SheetFields: Decodable, Sendable {
  public struct Row: Decodable, Sendable, Identifiable {
    public struct Edit: Decodable, Sendable {
      public let min, max, step: Double
    }
    public let id, label: String
    public let initial: Double
    public let edit: Edit?
  }
  public struct Derived: Decodable, Sendable {
    public let label, row: String
    public let periods: Int
  }
  public let total: Double
  public let unit: String
  public let rows: [Row]
  public let derived: [Derived]?

  public var initial: [String: Double] {
    Dictionary(uniqueKeysWithValues: rows.filter { $0.edit != nil }.map { ($0.id, $0.initial) })
  }

  public func remainder(_ inputs: [String: Double]) -> Double? {
    guard inputs.count == initial.count else { return nil }
    var left = (total * 100).rounded()
    for row in rows {
      if let edit = row.edit {
        guard let amount = inputs[row.id], amount >= edit.min, amount <= edit.max,
          (amount * 100).rounded() / 100 == amount,
          ((amount * 100).rounded() - (edit.min * 100).rounded()).truncatingRemainder(
            dividingBy: (edit.step * 100).rounded()) == 0
        else { return nil }
        left -= (amount * 100).rounded()
      } else {
        left -= (row.initial * 100).rounded()
      }
    }
    return left / 100
  }
}

extension SheetFields: PracticeTool {
  public static let template = "sheet"
  public var explores: Bool { true }

  public func complete(_ answer: ActivityAnswer) -> Bool {
    answer.positions.flatMap(remainder) == 0
  }

  public func distance(_ answer: ActivityAnswer?) -> Double {
    abs(remainder(answer?.positions ?? initial) ?? .infinity)
  }
}
