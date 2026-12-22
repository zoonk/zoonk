import Foundation
import OpenAPIRuntime

typealias LearnerSaying = Components.Schemas.LearnerSaying

protocol SettingsAPIClient: Sendable {
  func getSayings(token: String) async throws -> [LearnerSaying]
  func addSaying(_ text: String, token: String) async throws -> LearnerSaying
  func editSaying(id: String, text: String, token: String) async throws -> LearnerSaying
  func removeSaying(id: String, token: String) async throws
  func getPreferences(token: String) async throws -> LearningPreferences
  func updatePreferences(token: String, _ update: PreferencesUpdate) async throws
    -> LearningPreferences
  func getMemory(token: String) async throws -> LearnerMemory
  func setMemoryEnabled(token: String, _ enabled: Bool) async throws
  func updateMemoryFact(token: String, factId: String, statement: String) async throws
    -> MemoryFact
  func deleteMemoryFact(token: String, factId: String) async throws -> MemoryFact
  /// Nil when the fact changed since.
  func restoreMemoryFact(token: String, factId: String) async throws -> [MemoryFact]?
  func getAllowance(token: String) async throws -> PlanAllowance
  func getFreePlan() async throws -> FreePlan
  func getWebPlus(token: String) async throws -> WebPlus
  func exportAccountData(token: String) async throws -> Data
  func getProfileQuestions(token: String) async throws -> ProfileQuestions
  func answerProfileQuestion(token: String, _ input: Components.Schemas.ProfileAnswerInput)
    async throws -> ProfileQuestionView
}

struct SettingsAPI: SettingsAPIClient {
  let clients: APIClientFactory
  /// An About you answer can finish Personalize, and with it a mission.
  var moments: MissionMomentInbox?

  func getPreferences(token: String) async throws -> LearningPreferences {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserLearningProfile(
        query: .init(language: .init(rawValue: OnboardingAPI.language) ?? .en))
      {
      case .ok(let response):
        return LearningPreferences(try response.body.json.profile)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func updatePreferences(token: String, _ update: PreferencesUpdate) async throws
    -> LearningPreferences
  {
    guard let body = update.body else { throw APIError.unavailable }
    return try await clients.perform(token: token) { client in
      switch try await client.updateCurrentUserLearningProfile(
        query: .init(language: .init(rawValue: OnboardingAPI.language) ?? .en),
        body: .json(body))
      {
      case .ok(let response):
        return LearningPreferences(try response.body.json.profile)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func getProfileQuestions(token: String) async throws -> ProfileQuestions {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserProfileQuestions(.init()) {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func answerProfileQuestion(token: String, _ input: Components.Schemas.ProfileAnswerInput)
    async throws -> ProfileQuestionView
  {
    try await clients.perform(token: token) { client in
      switch try await client.answerCurrentUserProfileQuestion(body: .json(input)) {
      case .ok(let response):
        let answer = try response.body.json
        await moments?.hear(answer.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        return answer.question
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func getMemory(token: String) async throws -> LearnerMemory {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserMemory(.init()) {
      case .ok(let response):
        let memory = try response.body.json
        return LearnerMemory(enabled: memory.enabled, facts: memory.facts.map(MemoryFact.init))
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func setMemoryEnabled(token: String, _ enabled: Bool) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.updateCurrentUserMemorySettings(body: .json(.init(enabled: enabled)))
      {
      case .ok:
        return
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func updateMemoryFact(token: String, factId: String, statement: String) async throws
    -> MemoryFact
  {
    try await clients.perform(token: token) { client in
      let output = try await client.updateMemoryFact(
        path: .init(factId: factId), body: .json(.init(statement: statement)))

      switch output {
      case .ok(let response):
        return MemoryFact(try response.body.json.fact)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  /// Returns the fact an undo sends back.
  func deleteMemoryFact(token: String, factId: String) async throws -> MemoryFact {
    try await clients.perform(token: token) { client in
      switch try await client.deleteMemoryFact(path: .init(factId: factId)) {
      case .ok(let response):
        return MemoryFact(try response.body.json.change.previous)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  /// Returns the fact with the facts it had replaced.
  func restoreMemoryFact(token: String, factId: String) async throws -> [MemoryFact]? {
    try await clients.perform(token: token) { client in
      let output = try await client.createMemoryChangeReversal(
        body: .json(.init(changes: [.init(factId: nil, previousFactId: factId)])))

      switch output {
      case .ok(let response):
        return try response.body.json.restored.map(MemoryFact.init)
      case .conflict:
        return nil
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func getAllowance(token: String) async throws -> PlanAllowance {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserAllowance(.init()) {
      case .ok(let response):
        return PlanAllowance(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func getFreePlan() async throws -> FreePlan {
    try await clients.perform(token: nil) { client in
      switch try await client.getFreePlan() {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      default: throw APIError.unavailable
      }
    }
  }

  func getWebPlus(token: String) async throws -> WebPlus {
    try await clients.perform(token: token) { client in
      switch try await client.getStripeSubscriptionCancellation() {
      case .ok(let response):
        let plus = try response.body.json
        guard let state = WebPlus.State(rawValue: plus.state.rawValue) else {
          throw APIError.unavailable
        }
        return WebPlus(state: state, periodEnd: plus.periodEnd)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func exportAccountData(token: String) async throws -> Data {
    try await clients.perform(token: token) { client in
      switch try await client.exportCurrentUserData(.init()) {
      case .ok(let response):
        return try exportFile(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }
}

private func exportFile(_ value: some Encodable) throws -> Data {
  let encoder = JSONEncoder()
  encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
  encoder.dateEncodingStrategy = .iso8601
  return try encoder.encode(value)
}

extension SettingsAPI {
  func getSayings(token: String) async throws -> [LearnerSaying] {
    switch try await clients.perform(token: token, operation: { try await $0.getHowYouLearn() }) {
    case .ok(let response):
      return try response.body.json.sayings
    case .unauthorized: throw APIError.unauthorized
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func addSaying(_ text: String, token: String) async throws -> LearnerSaying {
    let output = try await clients.perform(token: token) {
      try await $0.createSaying(body: .json(.init(text: text)))
    }

    switch output {
    case .created(let response):
      return try response.body.json.saying
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound: throw APIError.notFound
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func editSaying(id: String, text: String, token: String) async throws -> LearnerSaying {
    let output = try await clients.perform(token: token) {
      try await $0.updateSaying(path: .init(sayingId: id), body: .json(.init(text: text)))
    }

    switch output {
    case .ok(let response): return try response.body.json.saying
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound: throw APIError.notFound
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func removeSaying(id: String, token: String) async throws {
    let output = try await clients.perform(token: token) {
      try await $0.deleteSaying(path: .init(sayingId: id))
    }

    switch output {
    case .noContent, .notFound: return
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .internalServerError, .undocumented: throw APIError.network
    }
  }
}
