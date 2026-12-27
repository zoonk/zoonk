import Foundation
import Observation

/// What the learner did on a screen's canvas beyond its answer: sliders moved, pieces placed, code
/// typed and run. The player keeps it exactly as long as the screen's answer, so a canvas made
/// again by a fold, a rotation, a resized window or Split View shows it as the learner left it,
/// Previous shows it with the result, and a screen whose answer starts over starts it over too.
@MainActor
@Observable
public final class ActivityWork {
  private var values: [String: any Sendable] = [:]

  public private(set) var fields: [String: String]
  public private(set) var milestone = 0
  public private(set) var failed = false
  public var runHint: String?
  private let template: String?
  private let changed: (@MainActor ([String: String]) -> Void)?

  public init(
    template: String? = nil, fields: [String: String] = [:],
    changed: (@MainActor ([String: String]) -> Void)? = nil
  ) {
    self.template = template
    self.fields = fields
    self.changed = changed
  }

  public func progress(_ moves: Int, failed: Bool) {
    guard template != nil else { return }
    milestone = max(milestone, moves)
    self.failed = self.failed || failed
  }

  private func group(_ key: String) -> (name: String, member: String)? {
    switch (template, key) {
    case ("argumentBuilder", "evidenceId"): ("picks", "evidence")
    case ("argumentBuilder", "reasoningId"): ("picks", "reasoning")
    case ("formulaModel", "events"), ("formulaModel", "sliders"): ("local", key)
    default: nil
    }
  }

  private func field(_ key: String) -> String {
    switch (template, key) {
    case ("categorize", "sorting"): "state"
    case ("timeline", "placements"): "draft"
    case ("unitCircle", "degrees"): "localDegrees"
    case ("distributionExplorer", "handles"): "localHandles"
    case ("codeRunner", "input"): "text"
    case ("patternTester", "hintsShown"): "shown"
    default: key
    }
  }

  private func decode<T: Decodable>(_ type: T.Type, _ text: String) -> T? {
    try? JSONDecoder().decode(type, from: Data(text.utf8))
  }

  public func value<Value>(_ key: String) -> Value? {
    if let stored = values[key] { return stored as? Value }
    if let group = group(key), let text = fields[group.name],
      let object = decode(JSONValue.self, text), let member = object[group.member],
      let type = Value.self as? any Decodable.Type
    {
      return (try? member.decode(as: type)) as? Value
    }
    guard let text = fields[field(key)] else { return nil }
    if key == "query", let sql = decode(String.self, text) {
      return EditorSource(sql) as? Value
    }
    if key == "edits", let edits = decode([Int: String].self, text) {
      return edits.mapValues { EditorSource($0) } as? Value
    }
    guard let type = Value.self as? any Decodable.Type else { return nil }
    return decode(type, text) as? Value
  }

  public func set<Value: Equatable & Sendable>(_ value: Value, for key: String) {
    if let stored: Value = self.value(key), stored == value {
      return
    }

    values[key] = value
    guard template != nil,
      ![
        "run", "editorRun", "queryRun", "isCalibrating", "simulated", "revealed", "picking",
        "missNote",
      ].contains(key),
      !key.hasPrefix("isExpanded-")
    else { return }
    let payload: any Encodable
    if let source = value as? EditorSource {
      payload = source.text
    } else if let edits = value as? [Int: EditorSource] {
      payload = edits.mapValues(\.text)
    } else if let stored = value as? any Encodable {
      payload = stored
    } else {
      return
    }
    guard let data = try? JSONEncoder().encode(payload) else { return }
    if let group = group(key) {
      var members =
        fields[group.name].flatMap { decode([String: JSONValue].self, $0) }
        ?? (group.name == "picks"
          ? ["evidence": .null, "reasoning": .null]
          : ["sliders": .object([:]), "events": .object([:])])
      members[group.member] = try? JSONDecoder().decode(JSONValue.self, from: data)
      guard let encoded = try? JSONEncoder().encode(members) else { return }
      fields[group.name] = String(decoding: encoded, as: UTF8.self)
    } else {
      fields[field(key)] = String(decoding: data, as: UTF8.self)
    }
    changed?(fields)
  }
}
