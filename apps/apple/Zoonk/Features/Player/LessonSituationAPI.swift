import Foundation
import OpenAPIRuntime

/// The order the active goal plays lessons in: main's `PlayerLessonOrder`.
struct PlayerLessonOrder: Hashable, Sendable {
  /// Nil for a guest or a learner without a goal, who play the default order.
  var goalId: String?
  var value: LessonOrderValue = .tryFirst
  /// The app changed the order and the learner hasn't finished a lesson that said so.
  var noticeOwed = false
}

/// A learner's world in a goal: what their kept decisions carried, the rules they saved and each
/// decision they kept. Main's `SituationWorld`.
struct SituationWorld: Decodable, Hashable, Sendable {
  struct Value: Decodable, Hashable, Sendable {
    let label: String
    let quantity: String
    let unit: SituationUnit
    let value: Double
  }

  struct Record: Decodable, Hashable, Sendable {
    let amount: Double
    let count: Int
    let label: String
    let record: String
    let remaining: Int
    let unit: SituationUnit
  }

  struct Rule: Decodable, Hashable, Sendable {
    let action: String
    let actionLabel: String
    let afterAmount: String?
    let beforeAction: String
    let beforeTrigger: String
    let slot: String
    let trigger: String
    let triggerLabel: String
    let unit: SituationUnit
    let value: Double
  }

  /// What a kept lesson started from: the values and records running before its run.
  struct Start: Decodable, Hashable, Sendable {
    struct Pending: Decodable, Hashable, Sendable {
      let amount: Double
      let count: Int
      let record: String
      let remaining: Int
    }

    let pending: [Pending]
    let values: [String: Double]
  }

  struct Decision: Decodable, Hashable, Sendable {
    /// One per beat reached, in the order played.
    let choices: [SituationChoice]
    let label: String
    let lessonId: String
    /// Null for the situation's seed.
    let start: Start?
    let stepId: String
    let turn: String
  }

  /// A lesson whose kept choice stopped applying when an earlier lesson was replayed.
  struct Dropped: Decodable, Hashable, Sendable {
    let lessonId: String
    let lessonTitle: String
    let stepId: String
  }

  /// Newest first.
  let decisions: [Decision]
  let dropped: [Dropped]
  let pending: [Record]
  let rules: [Rule]
  let title: String
  let values: [Value]
  let worldId: String

  /// Core's `lessonStart`: a lesson always starts from the world as it was before its own first
  /// kept run, so keeping it again never builds on itself. A world with no kept run gives the seed.
  func lessonStart(_ lessonId: String) -> SituationEngine.CarriedWorld? {
    if let own = decisions.first(where: { $0.lessonId == lessonId }) {
      return own.start.map { start in
        SituationEngine.CarriedWorld(
          pending: start.pending.map {
            SituationEngine.Pending(
              amount: $0.amount, count: Double($0.count), record: $0.record,
              remaining: Double($0.remaining))
          },
          values: start.values)
      }
    }

    guard !decisions.isEmpty else { return nil }

    return SituationEngine.CarriedWorld(
      pending: pending.map {
        SituationEngine.Pending(
          amount: $0.amount, count: Double($0.count), record: $0.record,
          remaining: Double($0.remaining))
      },
      values: Dictionary(
        values.map { ($0.quantity, $0.value) }, uniquingKeysWith: { _, last in last }))
  }
}

/// What a lesson's situations reopen on: the learner's last runs, by step, and their worlds.
struct LessonSituations: Hashable, Sendable {
  let goalId: String
  var saved: [String: [SituationChoice]] = [:]
  var worlds: [SituationWorld] = []

  /// What the situation starts from in this lesson: the learner's world before the lesson's own
  /// first keep, or the seed.
  func context(_ situation: Situation, lessonId: String) -> SituationEngine.Context {
    let world = worlds.first { $0.worldId == situation.world?.id }
    return SituationEngine.carriedContext(situation, world: world?.lessonStart(lessonId))
  }
}

private struct SavedValues: Codable {
  let choices: [SituationChoice]?
}

private struct ExplorationBody: Encodable {
  let stepId: String
  let values: SavedValues
}

extension LessonPlayerAPI {
  func lessonOrder(token: String) async throws -> PlayerLessonOrder {
    let output = try await clients.perform(token: token) { try await $0.getLessonOrder() }

    switch output {
    case .ok(let response):
      let order = try response.body.json
      return PlayerLessonOrder(
        goalId: order.goalId, value: LessonOrderValue(order.value) ?? .tryFirst,
        noticeOwed: order.noticeOwed)
    case .unauthorized: throw APIError.unauthorized
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  /// The learner's own pick for the goal: from then on the app never changes it.
  func setLessonOrder(goalId: String, order: LessonOrderValue, token: String) async throws -> Bool {
    let output = try await clients.perform(token: token) {
      try await $0.setGoalLessonOrder(
        path: .init(goalId: goalId), body: .json(.init(order: .init(order))))
    }

    switch output {
    case .ok: return true
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound: return false
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  /// The learner's last runs on these screens and their worlds in the goal. Either part that fails
  /// plays as if there were none.
  func situations(goalId: String, stepIds: [String], token: String) async throws
    -> LessonSituations
  {
    async let explorations = clients.perform(token: token) {
      try await $0.listExplorations(
        path: .init(goalId: goalId), query: .init(stepIds: stepIds.joined(separator: ",")))
    }
    async let worlds = self.worlds(goalId: goalId, token: token)

    var situations = LessonSituations(goalId: goalId)

    if case .ok(let response) = try await explorations,
      let list = try? response.body.json.explorations
    {
      for exploration in list {
        let values = try? StudyJSON.recode(exploration.values, as: SavedValues.self)
        if let choices = values?.choices { situations.saved[exploration.stepId] = choices }
      }
    }

    situations.worlds = (try? await worlds) ?? []
    return situations
  }

  func worlds(goalId: String, token: String) async throws -> [SituationWorld] {
    let output = try await clients.perform(token: token) {
      try await $0.listSituationWorlds(path: .init(goalId: goalId))
    }

    switch output {
    case .ok(let response):
      return try StudyJSON.recode(try response.body.json.worlds, as: [SituationWorld].self)
    case .unauthorized: throw APIError.unauthorized
    case .notFound, .badRequest: throw APIError.notFound
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  /// Starts the world over from its seed, keeping the learner's rules.
  func restartWorld(goalId: String, worldId: String, token: String) async throws -> SituationWorld {
    let output = try await clients.perform(token: token) {
      try await $0.restartSituationWorld(path: .init(goalId: goalId, worldId: worldId))
    }

    switch output {
    case .ok(let response): return try StudyJSON.recode(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    case .notFound, .badRequest: throw APIError.notFound
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  /// The run the learner ended on, kept in their world; the world it changed, if it has one.
  func keepRun(goalId: String, stepId: String, choices: [SituationChoice], token: String)
    async throws -> SituationWorld?
  {
    let output = try await clients.perform(token: token) {
      try await $0.keepSituationRun(
        path: .init(goalId: goalId),
        body: .json(.init(choices: choices.map(\.sent), stepId: stepId)))
    }

    switch output {
    case .ok(let response): return try? StudyJSON.recode(try response.body.json)
    case .noContent: return nil
    case .unauthorized: throw APIError.unauthorized
    default: return nil
    }
  }

  /// What the learner last left on a screen, so it reopens there. Never graded.
  func saveExploration(goalId: String, stepId: String, choices: [SituationChoice], token: String)
    async throws -> Bool
  {
    let body: Components.Schemas.SaveExplorationInput = try StudyJSON.recode(
      ExplorationBody(stepId: stepId, values: SavedValues(choices: choices.map(\.sent))))

    let output = try await clients.perform(token: token) {
      try await $0.saveExploration(path: .init(goalId: goalId), body: .json(body))
    }

    switch output {
    case .noContent: return true
    case .unauthorized: throw APIError.unauthorized
    default: return false
    }
  }

  /// The rule kept in the learner's world, and the world it's in.
  func saveRule(goalId: String, stepId: String, rule: SituationEngine.Rule, token: String)
    async throws -> SituationWorld?
  {
    let output = try await clients.perform(token: token) {
      try await $0.saveSituationRule(
        path: .init(goalId: goalId),
        body: .json(
          .init(
            action: rule.action, slot: rule.slot, stepId: stepId, trigger: rule.trigger,
            value: rule.value)))
    }

    switch output {
    case .ok(let response): return try? StudyJSON.recode(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    default: return nil
    }
  }
}

extension LessonOrderValue {
  init?(_ order: Components.Schemas.LessonOrder) {
    switch order {
    case .tryFirst: self = .tryFirst
    case .explainFirst: self = .explainFirst
    case .unrecognized: return nil
    }
  }
}

extension Components.Schemas.LessonOrder {
  init(_ order: LessonOrderValue) {
    switch order {
    case .tryFirst: self = .tryFirst
    case .explainFirst: self = .explainFirst
    }
  }
}
