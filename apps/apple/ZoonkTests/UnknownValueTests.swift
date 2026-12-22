import Foundation
import OpenAPIRuntime
import XCTest

@testable import Zoonk

/// A web release can add a value to any list the API sends, such as a new kind of stop, while the
/// apps in the stores don't know it. `unknown-values.json` names the fields where this app handles
/// that by itself, so the store check stops asking about them.
///
/// This puts a value the app doesn't know in each such field of every answer it reads, and compares
/// what its stores and screens get with the same answer without that row or that detail. Any field
/// that isn't in the file needs a reason in `unknown-values-asked.json`.
final class UnknownValueTests: XCTestCase {
  /// What an answer with a new value in one field becomes.
  enum Outcome: Hashable {
    /// Any value reads the same: the app doesn't use the field.
    case unread
    /// As if the row weren't in its list.
    case rowSkipped
    /// As if the optional detail weren't there.
    case leftOut
    /// The lesson's screen says to update the app or go on without it.
    case screenSkipped
    /// The screen gets the value as one it doesn't know. `Fixtures/unknown-values-checked.json` says
    /// what it draws, for each field where someone looked.
    case passedOn
    /// As one of the values it does know.
    case taken(as: String)
    /// The page says to update the app.
    case fails
    /// The app gets nothing here even with a value it knows, so this can't tell what a new one does.
    case unseen
    /// The answer made from the contract didn't read even with a value the app knows.
    case unreadable(String)

    var isHandled: Bool { [.unread, .rowSkipped, .leftOut, .screenSkipped].contains(self) }
  }

  func testNewValuesReachTheScreenAsDeclared() async throws {
    let outcomes = try await sweep()

    if let report = ProcessInfo.processInfo.environment["ZOONK_UNKNOWN_VALUES_REPORT"] {
      try Self.report(outcomes).write(toFile: report, atomically: true, encoding: .utf8)
    }

    let handled = Set(try names(in: "../unknown-values.json", as: [String].self))
    let checked = try names(in: "Fixtures/unknown-values-checked.json", as: [String: String].self)
    let asked = try names(in: "../unknown-values-asked.json", as: [String: [String]].self)
    let reasons = Set(asked.values.joined())

    for (name, found) in outcomes.sorted(by: { $0.key < $1.key }) {
      let unhandled = found.filter { _, outcome in
        !outcome.isHandled && outcome != .unseen
          && !(outcome == .passedOn && checked[name] != nil)
      }

      if handled.contains(name) {
        XCTAssert(
          unhandled.isEmpty && found.values.contains { $0 != .unseen },
          "\(name) is in unknown-values.json, but a new value isn't left out: \(found)")
      } else {
        XCTAssert(
          reasons.contains(name),
          """
          \(name): the app reads a list of values nobody decided about. If a new one can be left \
          out, make it so (APIEnumDecoding.swift) and add it to unknown-values.json; if leaving it \
          out would mislead or lose work, say why in unknown-values-asked.json. Now: \(found)
          """)
      }
    }

    XCTAssertEqual(handled.intersection(reasons), [], "A field is handled or asked about")
    XCTAssertEqual(Set(checked.keys).subtracting(handled), [], "What was checked is handled")
    XCTAssertEqual(
      handled.union(reasons).subtracting(outcomes.keys), [], "The contract has no such field")
  }

  /// The learner's own data: a value or a field this version doesn't know stays in their file.
  func testTheDataExportKeepsWhatTheAPISent() async throws {
    let sent = #"{"addressForm":"notInThisBuild","newField":[1]}"#
    let clients = APIClientFactory(
      baseURL: URL(string: "https://api.zoonk.test")!,
      transport: ContractServer(json: Data(sent.utf8), status: 200))

    let file = try await SettingsAPI(clients: clients).exportAccountData(token: "t")

    XCTAssertEqual(
      try JSONSerialization.jsonObject(with: file) as? NSDictionary,
      try JSONSerialization.jsonObject(with: Data(sent.utf8)) as? NSDictionary)
  }

  // MARK: The sweep

  /// Each field's outcome in each operation that sends it.
  private func sweep() async throws -> [String: [String: Outcome]] {
    let contract = try Contract()

    return try await withThrowingTaskGroup(of: (String, [(String, Outcome)]).self) { group in
      for (operation, read) in contractReaders {
        group.addTask {
          (operation, try await Self.outcomes(of: operation, in: contract, read: read))
        }
      }

      var outcomes: [String: [String: Outcome]] = [:]

      for try await (operation, found) in group {
        for (name, outcome) in found {
          // The same field can sit in two places of one answer: the worse one counts.
          let known = outcomes[name]?[operation]
          if known?.isHandled != false { outcomes[name, default: [:]][operation] = outcome }
        }
      }

      return outcomes
    }
  }

  @concurrent
  private static func outcomes(
    of operation: String, in contract: Contract, read: @escaping ContractReader
  ) async throws -> [(String, Outcome)] {
    var outcomes: [(String, Outcome)] = []

    for answer in contract.answers(of: operation) {
      func result(_ site: Contract.Site?, _ change: Contract.Change? = nil) async throws -> String {
        let made = contract.answer(answer.schema, site: site, change: change)
        let json = try JSONSerialization.data(withJSONObject: made, options: .fragmentsAllowed)
        let clients = APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!,
          transport: ContractServer(json: json, status: answer.status))
        return described(try await read(clients))
      }

      for site in contract.sites(in: answer.schema, named: operation) {
        let outcome = try await outcome(of: site, result: result)
        outcomes.append((site.name, outcome))
      }
    }

    return outcomes
  }

  private static func outcome(
    of site: Contract.Site, result: (Contract.Site?, Contract.Change?) async throws -> String
  ) async throws -> Outcome {
    let known: String

    do {
      known = try await result(site, nil)
    } catch {
      return .unreadable("\(error)")
    }

    guard let new = try? await result(site, .value(Contract.unknownValue)) else { return .fails }

    for (index, step) in site.steps.enumerated().reversed() {
      let change = Contract.Change.absent(after: index + 1)

      switch step {
      case .item, .field(_, isOptional: true):
        guard (try? await result(site, change)) == new else { continue }
        if new == known { return .unseen }
        return step == .item ? .rowSkipped : .leftOut
      case .branch, .entry, .field:
        continue
      }
    }

    if new.contains("unsupported"), !known.contains("unsupported") { return .screenSkipped }

    var taken: [String] = []

    for value in site.known where site.tag == nil {
      if (try? await result(site, .value(value))) == new { taken.append(value) }
    }

    if site.tag != nil, known == new { taken = Array(site.known.prefix(1)) }
    if taken.count == site.known.count, taken.count > 1 { return .unread }
    return taken.first.map { .taken(as: $0) } ?? .passedOn
  }

  /// A line for each field, for reading what every one becomes.
  private static func report(_ outcomes: [String: [String: Outcome]]) -> String {
    outcomes.sorted { $0.key < $1.key }.map { name, found in
      ([name] + found.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" })
        .joined(separator: "\t").replacingOccurrences(of: "\n", with: " ")
    }.joined(separator: "\n")
  }

  // MARK: What the app got

  /// Everything in a value, in one order, without the ids a model makes for itself.
  private static func described(_ value: Any) -> String {
    // A lesson's screens go through the renderers, which say what this version can play.
    let value =
      (value as? LessonStep).map { ActivityRendererRegistry.app.playable($0) as Any } ?? value
    let mirror = Mirror(reflecting: value)

    switch mirror.displayStyle {
    case .optional:
      return mirror.children.first.map { described($0.value) } ?? "nil"
    case .collection, .tuple:
      return "[" + mirror.children.map { described($0.value) }.joined(separator: ",") + "]"
    case .dictionary, .set:
      return "{" + mirror.children.map { described($0.value) }.sorted().joined(separator: ",") + "}"
    case .struct, .class, .enum:
      if mirror.children.isEmpty || value is Date || value is URL || value is Data {
        return "\(value)"
      }
      return "\(type(of: value))("
        + mirror.children.map { "\($0.label ?? ""):\(described($0.value))" }
        .joined(separator: ",") + ")"
    default:
      return "\(value)"
    }
  }

  private func names<Names: Decodable>(in file: String, as type: Names.Type) throws -> Names {
    let folder = testSourceURL().deletingLastPathComponent()
    return try JSONDecoder().decode(type, from: Data(contentsOf: folder.appending(path: file)))
  }
}
