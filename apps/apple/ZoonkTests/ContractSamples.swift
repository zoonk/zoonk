import Foundation

/// The API's contract, as the app's client is generated from it: every place an answer carries a
/// value from a list or a tagged union, and answers made from it to put a value there.
struct Contract: @unchecked Sendable {
  typealias Schema = [String: Any]

  /// A field whose values are a list (`GoalStop.status`), or a union told apart by a tag (`GoalNext`).
  struct Site: Sendable {
    let name: String
    let steps: [Step]
    /// The named schemas on the way to it.
    let within: [String]
    let known: [String]
    /// The tag's key when this is a union.
    let tag: String?
  }

  enum Step: Equatable, Sendable {
    case branch(Int)
    case entry
    case field(String, isOptional: Bool)
    case item

    var isBranch: Bool { if case .branch = self { true } else { false } }
  }

  /// What a step's place holds instead of its value.
  enum Change: Equatable {
    case absent(after: Int)
    case value(String)
  }

  static let unknownValue = "notInThisBuild"
  private static let sentinels: Set = ["__unknown_api_value__", "__unknown_api_union_tag__"]

  private let document: Schema
  private let schemas: [String: Schema]
  /// The operations the app calls, from the generator's configuration.
  let operations: [String]

  init() throws {
    let folder = testSourceURL().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "ZoonkAPI")
    // Written by `make api-client`, which every build runs first.
    let data = try Data(contentsOf: folder.appending(path: ".generated-contract.json"))
    let whole = try JSONSerialization.jsonObject(with: data) as? Schema ?? [:]
    document = Self.merged(whole) as? Schema ?? [:]
    schemas = (document["components"] as? Schema)?["schemas"] as? [String: Schema] ?? [:]
    let settings = try String(
      contentsOf: folder.appending(path: "Sources/ZoonkAPI/openapi-generator-config.yaml"),
      encoding: .utf8)
    operations = settings.split(separator: "\n").filter { $0.hasPrefix("    - ") }
      .map { String($0.dropFirst(6)) }
  }

  /// `allOf` only adds a description or `nullable` to one named schema, or joins plain objects.
  private static func merged(_ value: Any) -> Any {
    if let list = value as? [Any] { return list.map(merged) }
    guard let value = value as? Schema else { return value }
    var schema = value.mapValues(merged)
    guard let parts = schema.removeValue(forKey: "allOf") as? [Schema] else { return schema }

    return parts.reduce(schema) { whole, part in
      part.merging(whole) { theirs, ours in
        if let theirs = theirs as? Schema, let ours = ours as? Schema {
          return theirs.merging(ours) { $1 }
        }
        if let theirs = theirs as? [String], let ours = ours as? [String] { return theirs + ours }
        return ours
      }
    }
  }

  /// Each JSON the operation answers a success with.
  func answers(of operation: String) -> [(schema: Schema, status: Int)] {
    for case let methods as Schema in (document["paths"] as? Schema ?? [:]).values {
      for case let found as Schema in methods.values
      where found["operationId"] as? String == operation {
        let responses = found["responses"] as? Schema ?? [:]
        return responses.keys.filter { $0.hasPrefix("2") }.sorted().compactMap { status in
          let content = (responses[status] as? Schema)?["content"] as? Schema
          let json = (content?["application/json"] as? Schema)?["schema"] as? Schema
          return json.map { ($0, Int(status) ?? 200) }
        }
      }
    }
    return []
  }

  // MARK: Places

  /// Each named schema is walked once for each field that holds it, since a field decides whether
  /// what's in it can be left out.
  func sites(in schema: Schema, named operation: String) -> [Site] {
    var walked: Set<String> = []
    var sites: [Site] = []

    func walk(_ schema: Schema, _ name: String, _ steps: [Step], _ open: [String]) {
      if let reference = schema["$ref"] as? String {
        let target = Self.name(reference)
        guard !open.contains(target), walked.insert("\(name)>\(target)").inserted else { return }
        let held = schemas[target] ?? [:]
        // A list of values shared by many fields is named by each field that holds it.
        walk(held, held["enum"] == nil ? target : name, steps, open + [target])
        return
      }

      let branches = Self.branches(schema)

      if !branches.isEmpty {
        if let (key, known) = tag(of: branches) {
          sites.append(Site(name: name, steps: steps, within: open, known: known, tag: key))
        }
        for (index, branch) in branches.enumerated() where !isFallback(branch) {
          walk(branch, name, steps + [.branch(index)], open)
        }
        return
      }

      // Without a stand-in for a new value, it's the tag of a union: `kind` in `LanguageStep`.
      if let values = schema["enum"] as? [String],
        values.contains("__unknown_api_value__") || values.count > 1
      {
        sites.append(
          Site(
            name: name, steps: steps, within: open,
            known: values.filter { !Self.sentinels.contains($0) },
            tag: nil))
      }

      let required = Set(schema["required"] as? [String] ?? [])
      let properties = schema["properties"] as? [String: Schema] ?? [:]

      for key in properties.keys.sorted() {
        let field = properties[key]!
        let isOptional = !required.contains(key) || isNullable(field)
        walk(field, "\(name).\(key)", steps + [.field(key, isOptional: isOptional)], open)
      }

      if let items = schema["items"] as? Schema { walk(items, name, steps + [.item], open) }
      if let entries = schema["additionalProperties"] as? Schema {
        walk(entries, name, steps + [.entry], open)
      }
    }

    walk(schema, operation, [], [])
    return sites
  }

  private static func name(_ reference: String) -> String {
    reference.replacingOccurrences(of: "#/components/schemas/", with: "")
  }

  private static func branches(_ schema: Schema) -> [Schema] {
    schema["oneOf"] as? [Schema] ?? schema["anyOf"] as? [Schema] ?? []
  }

  private func isNullable(_ schema: Schema) -> Bool {
    schema["nullable"] as? Bool == true
      || (schema["$ref"] as? String).map { isNullable(schemas[Self.name($0)] ?? [:]) } == true
  }

  private func resolved(_ schema: Schema) -> Schema {
    (schema["$ref"] as? String).map { resolved(schemas[Self.name($0)] ?? [:]) } ?? schema
  }

  private func tag(of branches: [Schema]) -> (key: String, known: [String])? {
    for branch in branches {
      for (key, field) in resolved(branch)["properties"] as? [String: Schema] ?? [:] {
        let values = field["enum"] as? [String] ?? []
        if values.contains("__unknown_api_union_tag__") {
          return (key, values.filter { !Self.sentinels.contains($0) })
        }
      }
    }
    return nil
  }

  private func isFallback(_ branch: Schema) -> Bool {
    tag(of: [branch]) != nil && Self.branches(resolved(branch)).isEmpty
  }

  // MARK: Answers

  /// An answer with every field set, `site`'s row after one more in each list on the way to it, and
  /// `change` made there.
  func answer(_ schema: Schema, site: Site? = nil, change: Change? = nil) -> Any {
    make(schema, at: "a", steps: site?.steps[...] ?? [], open: [], site, change) ?? NSNull()
  }

  private func make(
    _ schema: Schema, at place: String, steps: ArraySlice<Step>?, open: [String],
    _ site: Site?, _ change: Change?
  ) -> Any? {
    if let reference = schema["$ref"] as? String {
      let target = Self.name(reference)
      let isRepeated = open.filter { $0 == target }.count > (steps == nil ? 0 : 1)
      guard !isRepeated else { return nil }
      return make(
        schemas[target] ?? [:], at: place, steps: steps, open: open + [target], site,
        change)
    }

    let isHere = steps?.isEmpty == true && site != nil
    if case .value(let value) = change, isHere, site?.tag == nil { return value }

    let branches = Self.branches(schema)

    if !branches.isEmpty {
      var made: Any?

      if case .branch(let index)? = steps?.first {
        made = make(
          branches[index], at: place, steps: steps?.dropFirst(), open: open, site,
          change)
      } else {
        for branch in branches where made == nil && !isFallback(branch) {
          made = make(
            branch, at: place, steps: nil, open: open, site, change)
        }
      }

      if isHere, case .value(let value) = change, let tag = site?.tag, var object = made as? Schema
      {
        object[tag] = value
        return object
      }

      return made
    }

    if let values = schema["enum"] as? [Any] {
      return values.first { !Self.sentinels.contains($0 as? String ?? "") }
    }

    if let items = schema["items"] as? Schema {
      return list(of: items, at: place, steps: steps, open: open, site, change)
    }

    if schema["properties"] != nil || schema["additionalProperties"] is Schema {
      return object(schema, at: place, steps: steps, open: open, site, change)
    }

    return scalar(schema, at: place)
  }

  private func list(
    of items: Schema, at place: String, steps: ArraySlice<Step>?, open: [String],
    _ site: Site?, _ change: Change?
  ) -> [Any] {
    let other = make(
      items, at: "\(place).0", steps: nil, open: open, site, change)
    guard steps?.first == .item, let rest = steps?.dropFirst(), let site else {
      return other.map { [$0] } ?? []
    }

    if change == .absent(after: site.steps.count - rest.count) { return other.map { [$0] } ?? [] }

    let row = make(items, at: "\(place).1", steps: rest, open: open, site, change)
    return [other, row].compactMap(\.self)
  }

  private func object(
    _ schema: Schema, at place: String, steps: ArraySlice<Step>?, open: [String],
    _ site: Site?, _ change: Change?
  ) -> Schema {
    let required = Set(schema["required"] as? [String] ?? [])
    var object: Schema = [:]

    for (key, field) in schema["properties"] as? [String: Schema] ?? [:] {
      var rest: ArraySlice<Step>?

      if case .field(key, _)? = steps?.first, let site, let steps {
        rest = steps.dropFirst()
        if change == .absent(after: site.steps.count - steps.count + 1) {
          if required.contains(key) { object[key] = NSNull() }
          continue
        }
      }

      if let value = make(
        field, at: "\(place).\(key)", steps: rest, open: open, site, change)
      {
        object[key] = value
      } else if required.contains(key) {
        object[key] = NSNull()
      }
    }

    if let entries = schema["additionalProperties"] as? Schema {
      let rest = steps?.first == .entry ? steps?.dropFirst() : nil
      object["entry"] = make(
        entries, at: "\(place).entry", steps: rest, open: open, site, change)
    }

    return object
  }

  private func scalar(_ schema: Schema, at place: String) -> Any? {
    switch schema["type"] as? String {
    case "string": string(schema["format"] as? String, at: place)
    // Never 0, which would hide a row that only adds to a count.
    case "integer", "number": max(schema["minimum"] as? Double ?? 1, 1)
    case "boolean": true
    case "object": Schema()
    default: nil
    }
  }

  private func string(_ format: String?, at place: String) -> String {
    switch format {
    case "date": return "2026-12-20"
    case "date-time": return "2026-12-20T10:00:00.000Z"
    case "uri": return "https://www.zoonk.com/\(place)"
    case "uuid":
      let digits = place.unicodeScalars.reduce(UInt64(5381)) { ($0 &* 33) &+ UInt64($1.value) }
      return "0198c7a1-1c2d-4e5f-8a9b-"
        + String(String(digits, radix: 16).suffix(12)).padded(to: 12)
    default: return place
    }
  }
}

extension String {
  fileprivate func padded(to length: Int) -> String {
    String(repeating: "0", count: max(0, length - count)) + self
  }
}
