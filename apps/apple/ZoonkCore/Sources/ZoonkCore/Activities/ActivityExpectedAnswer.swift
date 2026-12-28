import Foundation

/// Mirrors core's `computeExpected` and `matchesExpectedAnswer`, so the app and the server agree.
public enum ActivityExpectedAnswer: Hashable, Sendable {
  public struct Link: Codable, Hashable, Sendable {
    public let from: String
    public let to: String

    public init(from: String, to: String) {
      self.from = from
      self.to = to
    }
  }

  case assignment([String: String])
  case order([String])
  case selection([String])

  public var answer: ActivityAnswer {
    switch self {
    case .assignment(let pairs): .assignment(pairs)
    case .order(let ids): .order(ids)
    case .selection(let ids): .selection(ids)
    }
  }

  public func matches(_ answer: ActivityAnswer) -> Bool {
    switch self {
    case .assignment(let pairs):
      return answer.kind == "assignment" && answer.pairs == pairs
    case .order(let ids):
      return answer.kind == "order" && answer.ids == ids
    case .selection(let ids):
      return answer.kind == "selection" && answer.ids.map { $0.sorted() } == ids.sorted()
    }
  }

  /// Content whose fields don't decode is never right.
  public static func grader<Fields: Decodable & Sendable>(
    _ type: Fields.Type, expected: @escaping @Sendable (Fields) -> ActivityExpectedAnswer?
  ) -> @Sendable (ActivityStepContent, ActivityAnswer) -> Bool {
    { content, answer in
      guard let fields = try? content.fields(as: Fields.self), let expected = expected(fields)
      else {
        return false
      }

      return expected.matches(answer)
    }
  }
}

extension ActivityAnswer {
  public static func assignment(_ pairs: [String: String]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object([
        "kind": .string("assignment"), "pairs": .object(pairs.mapValues(JSONValue.string)),
      ]))
  }

  public static func order(_ ids: [String]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object(["kind": .string("order"), "ids": .array(ids.map(JSONValue.string))]))
  }

  public static func selection(_ ids: [String]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object(["kind": .string("selection"), "ids": .array(ids.map(JSONValue.string))]))
  }

  public static func links(_ links: [ActivityExpectedAnswer.Link]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object([
        "kind": .string("links"),
        "links": .array(
          links.map { .object(["from": .string($0.from), "to": .string($0.to)]) }),
      ]))
  }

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

  public var pairs: [String: String]? {
    guard case .object(let object) = value["pairs"] else {
      return nil
    }

    return object.compactMapValues { if case .string(let text) = $0 { text } else { nil } }
  }

  public var ids: [String]? {
    strings(at: "ids")
  }

  public var links: [ActivityExpectedAnswer.Link]? {
    guard case .array(let items) = value["links"] else {
      return nil
    }

    return items.compactMap { item in
      guard case .string(let from) = item["from"], case .string(let to) = item["to"] else {
        return nil
      }

      return ActivityExpectedAnswer.Link(from: from, to: to)
    }
  }

  private func strings(at key: String) -> [String]? {
    guard case .array(let items) = value[key] else {
      return nil
    }

    return items.compactMap { if case .string(let text) = $0 { text } else { nil } }
  }
}
