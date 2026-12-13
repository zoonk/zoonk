import Foundation

typealias CallPage = Components.Schemas.CallPage
typealias UnitCalls = Components.Schemas.UnitCalls
typealias CallHistory = Components.Schemas.CallHistory
typealias CallPreparation = Components.Schemas.CallPreparation
typealias PracticeCall = Components.Schemas.LanguagePracticeCall

enum CallSource: Hashable, Sendable {
  case practice(chapterId: String, goalId: String?)
  case personal(goalId: String, scenarioId: String?)
  case speakingMock(goalId: String)
  case examSpeaking(goalId: String, task: String)
  case checkpoint(blockId: String)

  var preparation: CallPreparation {
    switch self {
    case .practice(let chapterId, let goalId):
      .init(chapterId: chapterId, goalId: goalId, kind: .practice)
    case .personal(let goalId, let scenarioId):
      .init(goalId: goalId, kind: .personal, scenarioId: scenarioId)
    case .speakingMock(let goalId):
      .init(goalId: goalId, kind: .speakingMock)
    case .examSpeaking(let goalId, let task):
      .init(goalId: goalId, kind: .examSpeaking, task: task)
    case .checkpoint(let blockId):
      .init(blockId: blockId, kind: .checkpoint)
    }
  }

  var choosesSituation: Bool {
    if case .personal(_, nil) = self { return true }
    return false
  }

  func start(minutes: Int, previewId: String?) -> Components.Schemas.LanguageConversationStartInput?
  {
    switch self {
    case .practice(let chapterId, let goalId):
      .LanguageConversationStartInputPractice(
        .init(
          chapterId: chapterId, goalId: goalId, kind: .practice, minutes: Double(minutes),
          previewId: previewId))
    case .personal(let goalId, let scenarioId?):
      .LanguageConversationStartInputPersonal(
        .init(goalId: goalId, kind: .personal, minutes: Double(minutes), scenarioId: scenarioId))
    case .checkpoint(let blockId):
      .LanguageConversationStartInputCheckpoint(.init(blockId: blockId, kind: .checkpoint))
    case .personal, .speakingMock, .examSpeaking:
      nil
    }
  }
}

extension CallPage {
  var practiceTopics: [String] {
    guard let activity, let name = topics.first else { return topics }
    return [speakingTaskActivity(activity, officialName: name)] + topics.dropFirst()
  }
}

extension PracticeCall {
  var helpLimit: HelpLimit? {
    guard let limit, let tier = LearnerTier(rawValue: limit.tier.rawValue) else { return nil }
    return .reached(period: limit.period.rawValue, tier: tier, availableAt: limit.availableAt)
  }
}

extension LiveCallAPI {
  func unitCalls(goalId: String, token: String) async throws -> UnitCalls {
    try await clients.perform(token: token) { client in
      switch try await client.listUnitCalls(path: .init(goalId: goalId)) {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func history(goalId: String, cursor: String? = nil, token: String) async throws -> CallHistory {
    try await clients.perform(token: token) { client in
      switch try await client.listCalls(path: .init(goalId: goalId), query: .init(cursor: cursor)) {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func page(_ source: CallSource, token: String) async throws -> CallPage {
    let input = source.preparation
    guard let kind = Operations.GetCallPage.Input.Query.KindPayload(rawValue: input.kind.rawValue)
    else { throw APIError.notFound }

    return try await clients.perform(token: token) { client in
      switch try await client.getCallPage(
        query: .init(
          chapterId: input.chapterId, goalId: input.goalId, kind: kind,
          scenarioId: input.scenarioId, task: input.task))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func prepare(_ input: CallPreparation, token: String) async throws -> Refusable<Void> {
    let result: Written<Refusable<Void>> = try await clients.perform(token: token) { client in
      switch try await client.prepareCall(body: .json(input)) {
      case .ok: return .done(.done(()))
      case .accepted(let response):
        return .writing(generationID: try response.body.json.generationId)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      case .code402(let response):
        return .done(.refused(voiceRefusal(status: 402, error: try? response.body.json)))
      case .conflict(let response):
        return .done(.refused(voiceRefusal(status: 409, error: try? response.body.json)))
      case .unprocessableContent(let response):
        return .done(.refused(voiceRefusal(status: 422, error: try? response.body.json)))
      case .tooManyRequests(let response):
        return .done(.refused(voiceRefusal(status: 429, error: try? response.body.json)))
      case .serviceUnavailable(let response):
        return .done(.refused(voiceRefusal(status: 503, error: try? response.body.json)))
      default: throw APIError.unavailable
      }
    }
    switch result {
    case .done(let value): return value
    case .writing(let run):
      try await clients.waitUntilWritten(id: run, token: token)
      try Task.checkCancellation()
      return .done(())
    }
  }
}
