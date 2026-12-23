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
    /// The lesson's screen says this version can't show it, and the learner goes on without it.
    case screenSkipped
    /// The screen gets the value as one it doesn't know, and `UnknownValueScreens` saw it draw the
    /// rest without it.
    case drawnWithout
    /// The learner's file holds what the API sent.
    case keptAsSent
    /// The screen gets the value as one it doesn't know, and nothing says what it draws.
    case passedOn
    /// As one of the values it does know.
    case taken(as: String)
    /// The page says this version can't show it.
    case fails
    /// The app gets nothing here even with a value it knows, so this can't tell what a new one does.
    case unseen
    /// The answer made from the contract didn't read even with a value the app knows.
    case unreadable(String)

    var isHandled: Bool {
      [.unread, .rowSkipped, .leftOut, .screenSkipped, .drawnWithout, .keptAsSent].contains(self)
    }
  }

  func testNewValuesReachTheScreenAsDeclared() async throws {
    let outcomes = try await sweep()

    if let report = ProcessInfo.processInfo.environment["ZOONK_UNKNOWN_VALUES_REPORT"] {
      try Self.report(outcomes).write(toFile: report, atomically: true, encoding: .utf8)
    }

    let handled = Set(try names(in: "../unknown-values.json", as: [String].self))
    let asked = try names(in: "../unknown-values-asked.json", as: [String: [String]].self)
    let reasons = Set(asked.values.joined())

    for (name, found) in outcomes.sorted(by: { $0.key < $1.key }) {
      let unhandled = found.filter { _, outcome in
        !outcome.isHandled && outcome != .unseen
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
    let checked = await UnknownValueScreens.fields
    XCTAssertEqual(checked.subtracting(handled), [], "What was checked is handled")
    XCTAssertEqual(
      handled.union(reasons).subtracting(outcomes.keys), [], "The contract has no such field")
  }

  /// The sweep reads only what `contractReaders` lists, so a new feature's answers would pass unseen.
  func testEveryListOfValuesTheAppReadsIsInTheSweep() throws {
    let contract = try Contract()

    func fields(of operations: some Sequence<String>) -> Set<String> {
      Set(
        operations.flatMap { operation in
          contract.answers(of: operation).flatMap {
            contract.sites(in: $0.schema, named: operation).map(\.name)
          }
        })
    }

    XCTAssertEqual(
      fields(of: contract.operations).subtracting(fields(of: contractReaders.keys)).sorted(),
      Self.neverRead,
      "The app calls operations that send these. Add one that reads each to contractReaders.")
  }

  /// Sent by operations nobody has put in the sweep yet. Take one out as it joins; add none.
  private static let neverRead = [
    "AllowanceLimit.period", "AllowanceLimit.tier", "ContentWriting.status", "Generation.kind",
    "Generation.status", "GoalCreateResponse.generations.kind", "GoalGeneration.kind",
    "LearnerReadingScript.readingScript", "LessonClockResult.status", "LessonPlaceResult.status",
    "MockEssayGrades.status", "MockPlanOfferResult.status", "OwnLevelChange.direction",
    "OwnLevelChange.level", "SpokenTakeRecording.status", "UploadToken.type",
    "continueGoalAtNextLevel.generations.kind",
  ]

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

  /// What the app got from the JSON it was sent, only ever read.
  struct Answer: @unchecked Sendable {
    let got: Any
    let sent: Data
  }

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
          let known = outcomes[name]?[operation] ?? .unseen
          if known.isHandled || known == .unseen, outcome != .unseen || known == .unseen {
            outcomes[name, default: [:]][operation] = outcome
          }
        }
      }

      return outcomes
    }
  }

  @concurrent
  private static func outcomes(
    of operation: String, in contract: Contract, read reader: @escaping ContractReader
  ) async throws -> [(String, Outcome)] {
    var outcomes: [(String, Outcome)] = []

    for answer in contract.answers(of: operation) {
      func read(_ site: Contract.Site, _ change: Contract.Change?) async throws -> Answer {
        let made = contract.answer(answer.schema, site: site, change: change)
        let json = try JSONSerialization.data(withJSONObject: made, options: .fragmentsAllowed)
        let clients = APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!,
          transport: ContractServer(json: json, status: answer.status))
        return Answer(got: try await reader(clients), sent: json)
      }

      func result(_ site: Contract.Site, _ change: Contract.Change?) async throws -> String {
        described(try await read(site, change).got)
      }

      for site in contract.sites(in: answer.schema, named: operation) {
        var outcome = try await outcome(of: site, result: result)

        if !outcome.isHandled, let new = try? await read(site, .value(Contract.unknownValue)) {
          if let file = new.got as? String, try json(Data(file.utf8)) == json(new.sent) {
            outcome = .keptAsSent
          } else if await UnknownValueScreens.leavesOut(site.name, in: new) == true {
            outcome = .drawnWithout
          }
        }

        outcomes.append((site.name, outcome))
      }
    }

    return outcomes
  }

  private static func outcome(
    of site: Contract.Site, result: (Contract.Site, Contract.Change?) async throws -> String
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
      case .item, .field:
        guard (try? await result(site, change)) == new else { continue }
        guard new == known else { return step == .item ? .rowSkipped : .leftOut }
        if case .field(_, isOptional: false) = step { continue }
        return await isLeftUnread(site, known: known, result: result) ? .unread : .unseen
      case .branch, .entry:
        continue
      }
    }

    if new.ranges(of: "unsupported").count > known.ranges(of: "unsupported").count {
      return .screenSkipped
    }

    // The app reads it as nothing where the API always sends something.
    if let value = site.known.first,
      known.ranges(of: ":\(value)").contains(where: {
        known.replacingCharacters(in: $0, with: ":nil") == new
      })
    {
      return .leftOut
    }

    var taken: [String] = []

    for value in site.known where site.tag == nil {
      if (try? await result(site, .value(value))) == new { taken.append(value) }
    }

    if site.tag != nil, known == new {
      // Not even the known one shows when the app can't draw the example around it.
      guard !known.contains("unsupported") else { return .unseen }
      taken = Array(site.known.prefix(1))
    }
    if taken.count == site.known.count, taken.count > 1 { return .unread }
    return taken.first.map { .taken(as: $0) } ?? .passedOn
  }

  private static func json(_ data: Data) throws -> NSObject? {
    try JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed) as? NSObject
  }

  /// Whether the app shows what's around a value that never changes what it gets. A lesson's
  /// content and a mistake practice are read by types that take each part or leave it, whatever the
  /// values beside it, so there it means nothing reads the value. Elsewhere a screen may read it
  /// only in another state.
  private static func isLeftUnread(
    _ site: Contract.Site, known: String,
    result: (Contract.Site, Contract.Change?) async throws -> String
  ) async -> Bool {
    guard
      site.within.contains(
        where: ["PlayableLibraryStep", "TutorFigureContent", "MistakePractice"].contains)
    else {
      return false
    }

    for index in site.steps.indices.reversed() where !site.steps[index].isBranch {
      guard let without = try? await result(site, .absent(after: index + 1)), without != known
      else { continue }
      // Its row went because the app can't draw the example around it.
      return known.ranges(of: "unsupported").count <= without.ranges(of: "unsupported").count
    }

    return false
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

    // What an activity's canvas or a figure draws from, not the JSON it came in.
    if let content = value as? ActivityExploreContent {
      let drawing = ActivityRendererRegistry.app.drawing(content)
      return "\(content.template)(\(drawing.map(described) ?? "unsupported"))"
    }
    if let content = value as? ActivityStepContent {
      let drawing = ActivityRendererRegistry.app.renderer(for: content.template)?
        .drawing(content.payload)
      let asked = mirror.children.filter { $0.label != "payload" }
      return "\(drawing.map(described) ?? "unsupported"),"
        + asked.map { "\($0.label ?? ""):\(described($0.value))" }.joined(separator: ",")
    }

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
