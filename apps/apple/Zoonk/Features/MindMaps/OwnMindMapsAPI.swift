import Foundation
import OpenAPIRuntime

/// What one request for a map answered: the map at its address, or why it didn't start.
enum MindMapMakeAnswer: Equatable, Sendable {
  case made(OwnMindMap)
  case refused(MindMapMakeFailure)

  /// Only a map made wrote anything; a refusal changed nothing.
  var isMade: Bool {
    if case .made = self { true } else { false }
  }
}

protocol OwnMindMapsAPIClient: Sendable {
  func list(token: String) async throws -> OwnMindMapList
  func map(token: String, id: String) async throws -> OwnMindMap
  /// The same `clientKey` sent again answers with the same map and counts nothing more.
  func make(token: String, clientKey: String, words: String?, sourceIds: [String]) async throws
    -> MindMapMakeAnswer
  /// A failed map's request sent again as the learner first sent it, words and files; the same
  /// `clientKey` sent again answers with the same request.
  func retry(token: String, id: String, clientKey: String) async throws -> MindMapMakeAnswer
  func delete(token: String, id: String) async throws
  func share(token: String, id: String) async throws -> MindMapShare
  func stopSharing(token: String, id: String) async throws
  func publicMap(token: String?, slug: String) async throws -> PublicMindMap
  func save(token: String, slug: String) async throws -> OwnMindMap
  /// Whether the learner keeps the public map at `slug`: that one map, not their whole list.
  func librarySave(token: String, slug: String) async throws -> LibraryMindMapSave
  func sharedMap(code: String) async throws -> SharedMindMap
  /// Where a shared map's picture is read, through its code.
  func sharedPicture(code: String) -> URL
}

struct OwnMindMapsAPI: OwnMindMapsAPIClient {
  let clients: APIClientFactory
  /// A map linked as it's made is a Study tools step, which can finish the mission.
  var moments: MissionMomentInbox?

  func list(token: String) async throws -> OwnMindMapList {
    try await clients.perform(token: token) { client in
      switch try await client.listOwnMindMaps() {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func map(token: String, id: String) async throws -> OwnMindMap {
    try await clients.perform(token: token) { client in
      switch try await client.getOwnMindMap(path: .init(mindMapId: id)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .badRequest: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func make(token: String, clientKey: String, words: String?, sourceIds: [String]) async throws
    -> MindMapMakeAnswer
  {
    try await clients.perform(token: token) { client in
      let output = try await client.createMindMap(
        body: .json(
          .init(
            clientKey: clientKey, language: try Self.language(),
            sourceIds: sourceIds.isEmpty ? nil : sourceIds, words: words)))

      switch output {
      case .ok(let response):
        let answer = try response.body.json
        await moments?.hear(answer.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        return .made(try PracticeJSON.recode(answer.mindMap))
      case .accepted(let response):
        let answer = try response.body.json
        await moments?.hear(answer.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        return .made(try PracticeJSON.recode(answer.mindMap))
      case .unprocessableContent(let response):
        let ids = Self.sourceIds(try? response.body.json)
        return .refused(.materialUnavailable(ids))
      case .code402(let response):
        return try Self.refusal(try? response.body.json, status: 402)
      case .forbidden(let response):
        return try Self.refusal(try? response.body.json, status: 403)
      case .tooManyRequests(let response):
        return try Self.refusal(try? response.body.json, status: 429)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func retry(token: String, id: String, clientKey: String) async throws -> MindMapMakeAnswer {
    try await clients.perform(token: token) { client in
      let output = try await client.retryMindMap(
        path: .init(mindMapId: id), body: .json(.init(clientKey: clientKey)))

      switch output {
      case .ok(let response):
        let answer = try response.body.json
        await moments?.hear(answer.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        return .made(try PracticeJSON.recode(answer.mindMap))
      case .accepted(let response):
        let answer = try response.body.json
        await moments?.hear(answer.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        return .made(try PracticeJSON.recode(answer.mindMap))
      case .unprocessableContent(let response):
        return .refused(.materialUnavailable(Self.sourceIds(try? response.body.json)))
      case .code402(let response):
        return try Self.refusal(try? response.body.json, status: 402)
      case .forbidden(let response):
        return try Self.refusal(try? response.body.json, status: 403)
      case .tooManyRequests(let response):
        return try Self.refusal(try? response.body.json, status: 429)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func delete(token: String, id: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.deleteOwnMindMap(path: .init(mindMapId: id)) {
      // Gone already is what deleting asked for.
      case .noContent, .notFound: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func share(token: String, id: String) async throws -> MindMapShare {
    try await clients.perform(token: token) { client in
      switch try await client.shareMindMap(path: .init(mindMapId: id)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func stopSharing(token: String, id: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.stopSharingMindMap(path: .init(mindMapId: id)) {
      case .noContent, .notFound: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func publicMap(token: String?, slug: String) async throws -> PublicMindMap {
    try await clients.perform(token: token) { client in
      switch try await client.getLibraryMindMap(path: .init(slug: slug)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .notFound, .badRequest: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func save(token: String, slug: String) async throws -> OwnMindMap {
    try await clients.perform(token: token) { client in
      switch try await client.saveLibraryMindMap(path: .init(slug: slug)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json.mindMap)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func librarySave(token: String, slug: String) async throws -> LibraryMindMapSave {
    try await clients.perform(token: token) { client in
      switch try await client.getSavedLibraryMindMap(path: .init(slug: slug)) {
      case .ok(let response):
        return LibraryMindMapSave(mindMapID: try response.body.json.mindMapId)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func sharedMap(code: String) async throws -> SharedMindMap {
    try await clients.perform(token: nil) { client in
      switch try await client.getSharedMindMap(path: .init(code: code)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .notFound, .badRequest: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func sharedPicture(code: String) -> URL {
    clients.serverURL.appending(path: "shared/mind-maps/\(code)/image")
  }

  /// The map's language is the app's.
  private static func language() throws -> Components.Schemas.MindMapRequestInput.LanguagePayload {
    guard
      let language = Components.Schemas.MindMapRequestInput.LanguagePayload(
        rawValue: OnboardingAPI.language)
    else {
      return .en
    }

    return language
  }

  private static func sourceIds(_ error: Components.Schemas._Error?) -> [String] {
    struct Details: Decodable {
      let sourceIds: [String]
    }

    guard let details = error?.error.details, let data = try? JSONEncoder().encode(details) else {
      return []
    }

    return (try? JSONDecoder().decode(Details.self, from: data).sourceIds) ?? []
  }

  /// A limit names what ran out in `details.limit.resource`: the small AI help that reads the
  /// words, or the maps themselves.
  private static func refusal(_ error: Components.Schemas._Error?, status: Int) throws
    -> MindMapMakeAnswer
  {
    let refusal = voiceRefusal(status: status, error: error)

    guard let limit = refusal.limit else {
      throw APIError.unavailable
    }

    let details = refusal.details?.value as? [String: (any Sendable)?]
    let resource = ((details?["limit"] ?? nil) as? [String: (any Sendable)?])?["resource"] ?? nil

    return .refused(
      .refused(
        MindMapLimit(limit: limit, resource: resource as? String == "aiSpend" ? .aiSpend : .mindMap)
      ))
  }
}
