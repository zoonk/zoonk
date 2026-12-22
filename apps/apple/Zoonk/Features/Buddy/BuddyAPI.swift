import Foundation

typealias BuddyStatus = Components.Schemas.BuddyStatus
typealias MemoryInsight = Components.Schemas.MemoryInsight
/// A page of a goal's Buddy conversations, the latest asked in first.
typealias BuddyConversations = Components.Schemas.BuddyConversations
typealias BuddyConversation = Components.Schemas.BuddyConversations.ConversationsPayloadPayload
/// Every pair the learner owns or can earn, the one to go for next and the Challenge wins trophy.
typealias BuddyCollection = Components.Schemas.MilestoneList
typealias CollectionPair = Components.Schemas.CollectionGlasses
typealias CollectionOpens = Components.Schemas.CollectionOpens
typealias ChallengeWinsTrophy = Components.Schemas.ChallengeWinsTrophy
/// A page of the challenges won, newest first.
typealias ChallengeWinsPage = Components.Schemas.MilestoneWinsPage
typealias ChallengeWin = Components.Schemas.ChallengeWin

struct BuddyChoice: Equatable, Sendable {
  var kind: BuddyKind
  var name: String?
  var glasses: BuddyGlasses

  var input: Components.Schemas.BuddyInput? {
    guard let kind = Components.Schemas.BuddyInput.KindPayload(rawValue: kind.rawValue),
      let glasses = Components.Schemas.BuddyInput.GlassesPayload(rawValue: glasses.rawValue)
    else { return nil }
    return .init(glasses: glasses, kind: kind, name: name)
  }
}

protocol BuddyAPIClient: Sendable {
  func status(timeZone: String, token: String) async throws -> BuddyStatus
  func conversations(goalId: String, cursor: String?, token: String) async throws
    -> BuddyConversations
  func deleteConversation(goalId: String, conversationId: String, token: String) async throws
  func collection(token: String) async throws -> BuddyCollection
  func wins(cursor: String?, token: String) async throws -> ChallengeWinsPage
  func save(_ buddy: BuddyChoice, token: String) async throws
  func wear(_ glasses: BuddyGlasses, token: String) async throws
  /// Acknowledges a tip; the insight as the answer left it, nil when it was answered elsewhere.
  func answer(insightId: String, token: String) async throws -> MemoryInsight?
}

struct BuddyAPI: BuddyAPIClient {
  let clients: APIClientFactory

  func status(timeZone: String, token: String) async throws -> BuddyStatus {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserBuddy(query: .init(timeZone: timeZone)) {
      case .ok(let response):
        var status = try response.body.json
        // Today lists the missions, from its own read.
        status.goalMissions = nil
        status.today?.missions = []
        return status
      case .unauthorized:
        throw APIError.unauthorized
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func conversations(goalId: String, cursor: String?, token: String) async throws
    -> BuddyConversations
  {
    try await clients.perform(token: token) { client in
      switch try await client.listBuddyConversations(
        path: .init(goalId: goalId), query: .init(cursor: cursor))
      {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func deleteConversation(goalId: String, conversationId: String, token: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.deleteBuddyConversation(
        path: .init(goalId: goalId, conversationId: conversationId))
      {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      case .badRequest, .conflict, .internalServerError, .undocumented: throw APIError.unavailable
      }
    }
  }

  func collection(token: String) async throws -> BuddyCollection {
    try await clients.perform(token: token) { client in
      switch try await client.listCurrentUserMilestones() {
      case .ok(let response):
        var collection = try response.body.json
        // A pair this version can't draw has no tile, and one that's earned somewhere it doesn't
        // know has no start.
        collection.glasses.removeAll { $0.glasses == .unrecognized }
        for index in collection.glasses.indices {
          if case .CollectionOpensUnknown = collection.glasses[index].opens?.value1 {
            collection.glasses[index].opens = nil
          }
        }
        return collection
      case .unauthorized:
        throw APIError.unauthorized
      case .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func wins(cursor: String?, token: String) async throws -> ChallengeWinsPage {
    try await clients.perform(token: token) { client in
      switch try await client.listCurrentUserMilestoneWins(query: .init(cursor: cursor)) {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func save(_ buddy: BuddyChoice, token: String) async throws {
    guard let input = buddy.input else { throw APIError.unavailable }
    try await save(.init(buddy: .init(value1: input)), token: token)
  }

  func wear(_ glasses: BuddyGlasses, token: String) async throws {
    guard
      let input = Components.Schemas.LearningProfileUpdate.BuddyGlassesPayload(
        rawValue: glasses.rawValue)
    else { throw APIError.unavailable }
    try await save(.init(buddyGlasses: input), token: token)
  }

  private func save(_ update: Components.Schemas.LearningProfileUpdate, token: String) async throws
  {
    try await clients.perform(token: token) { client in
      let output = try await client.updateCurrentUserLearningProfile(body: .json(update))

      switch output {
      case .ok:
        return
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .unprocessableContent, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func answer(insightId: String, token: String) async throws -> MemoryInsight? {
    let body = Components.Schemas.MemoryInsightAnswer(status: .accepted)

    return try await clients.perform(token: token) { client in
      let output = try await client.answerMemoryInsight(
        path: .init(insightId: insightId), body: .json(body))

      switch output {
      case .ok(let response):
        return try response.body.json.insight
      case .conflict:
        // An insight answered elsewhere is answered: Today reads it again either way.
        return nil
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }
}
