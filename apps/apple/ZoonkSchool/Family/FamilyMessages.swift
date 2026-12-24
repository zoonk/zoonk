import Foundation
import OpenAPIRuntime
import ZoonkSchoolsAPI

typealias SeenMessage = ZoonkSchoolsAPI.Components.Schemas.SeeMessageOutput
typealias OfferedTimes = ZoonkSchoolsAPI.Components.Schemas.SeeMeetingTimesOutput
typealias AnswerChoice = ZoonkSchoolsAPI.Components.Schemas.AnswerChoice
typealias FamilyQuestion = ZoonkSchoolsAPI.Components.Schemas.ListQuestionsOutputPayload
typealias MeetingTogether = ZoonkSchoolsAPI.Components.Schemas.ListMeetingsTogetherOutputPayload

/// What a school asks a family, and how they answer it: whoever is signed in, or whoever holds the
/// link one message came with.
@MainActor
final class FamilyMessages {
  private static let fresh = Duration.seconds(60)
  private static let mostVoice = 10_000_000

  private let client: SchoolsClient
  private let cache: any SchoolCaching
  private let link: MessageLink?
  private var seen: [String: Resource<SeenMessage>] = [:]
  private var offered: [String: Resource<OfferedTimes>] = [:]

  init(client: SchoolsClient, cache: any SchoolCaching, link: MessageLink? = nil) {
    self.client = client
    self.cache = cache
    self.link = link
  }

  func message(_ deliveryID: String) -> Resource<SeenMessage> {
    if let known = seen[deliveryID] { return known }

    let read: Resource<SeenMessage> = resource { [self] session in
      try await ask(session) {
        try await $0.seeMessage(body: .json(.init(deliveryId: deliveryID))).ok.body.json.data
      }
    }
    seen[deliveryID] = read
    return read
  }

  func times(_ deliveryID: String) -> Resource<OfferedTimes> {
    if let known = offered[deliveryID] { return known }

    let read: Resource<OfferedTimes> = resource { [self] session in
      try await ask(session) {
        try await $0.seeMeetingTimes(body: .json(.init(deliveryId: deliveryID))).ok.body.json.data
      }
    }
    offered[deliveryID] = read
    return read
  }

  func answering(_ deliveryID: String) -> any FamilyAnswering {
    AnsweringOne(deliveryID: deliveryID, messages: self)
  }

  /// Every teacher who wants to talk, on one trip.
  func bookTogether(_ meetings: [MeetingTogether], key: UUID) async
    -> MutationResult<SchoolAnswer<Bool>>
  {
    guard let first = meetings.first else { return .obsolete }

    return await change(key) {
      _ = try await $0.bookTogether(
        headers: .init(idempotencyKey: $1),
        body: .json(
          .init(
            deliveryId: first.deliveryId,
            others: meetings.dropFirst().map {
              .init(deliveryId: $0.deliveryId, slotId: $0.slotId)
            }, slotId: first.slotId))
      ).ok
      return true
    }
  }

  /// Somebody has it in front of them, which the school sees.
  func opened(_ deliveryID: String) async {
    _ = await cache.change(invalidating: []) { [self] session in
      try await ask(session) {
        _ = try await $0.openMessage(body: .json(.init(deliveryId: deliveryID))).ok
      }
    }
  }

  /// No more of the school's messages where this one came, or again after all.
  func stop(_ stops: Bool, _ deliveryID: String, key: UUID) async
    -> MutationResult<SchoolAnswer<Bool>>
  {
    // The message stays as it was: only what comes next stops.
    await cache.change(invalidating: []) { [self] session in
      try await ask(session, key: key) {
        try await $0.stopMessages(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(deliveryId: deliveryID, stops: stops))
        ).ok.body.json.data.stopped
      }
    }
  }

  /// The message read aloud, for a phone with no voice in its language.
  func voice(_ deliveryID: String) async -> Data? {
    let read = await cache.change(invalidating: []) { [self] session in
      try await ask(session) {
        try await Data(
          collecting: $0.voiceMessage(body: .json(.init(deliveryId: deliveryID))).ok.body.audioMpeg,
          upTo: Self.mostVoice)
      }
    }

    return if case .done(.done(let data)) = read { data } else { nil }
  }

  /// An answer about an absence changes the child's day too.
  fileprivate func change<Value: Sendable>(
    _ key: UUID, _ operation: (ZoonkSchoolsAPI.Client, String) async throws -> Value
  ) async -> MutationResult<SchoolAnswer<Value>> {
    await cache.change(invalidating: [.family, .messages, .today]) { session in
      try await ask(session, key: key, operation)
    }
  }

  /// For what's kept beside the message, which nothing shows until an answer names it.
  fileprivate func give<Value: Sendable>(
    _ operation: (ZoonkSchoolsAPI.Client) async throws -> Value
  ) async -> MutationResult<SchoolAnswer<Value>> {
    await cache.change(invalidating: []) { try await ask($0, operation) }
  }

  private func resource<Value: Equatable & Sendable>(
    _ fetch: @escaping Resource<Value>.Fetch
  ) -> Resource<Value> {
    cache.resource(
      audience: .signedIn, domains: [.messages], maxAge: Self.fresh, isEmpty: { _ in false },
      fetch: fetch)
  }

  private func ask<Value: Sendable>(
    _ session: AuthenticatedSession?,
    _ operation: (ZoonkSchoolsAPI.Client) async throws -> Value
  ) async throws -> Value {
    guard let link else { return try await client.ask(session, operation) }
    return try await link.noticing { try await client.ask(session, operation) }
  }

  private func ask<Value: Sendable>(
    _ session: AuthenticatedSession, key: UUID,
    _ operation: (ZoonkSchoolsAPI.Client, String) async throws -> Value
  ) async throws -> Value {
    try await ask(session) { try await operation($0, key.uuidString.lowercased()) }
  }
}

private struct AnsweringOne: FamilyAnswering {
  let deliveryID: String
  let messages: FamilyMessages

  func answer(_ answer: FamilyAnswer, key: UUID) async -> MutationResult<SchoolAnswer<AfterAnswer>>
  {
    await messages.change(key) {
      let next = try await $0.answerMessage(
        headers: .init(idempotencyKey: $1),
        body: .json(
          .init(
            choice: answer.choice, deliveryId: deliveryID,
            file: answer.file.map { .init(value1: .init($0)) },
            voice: answer.voice.map { .init(value1: .init($0)) }, words: answer.words))
      ).ok.body.json.data.next

      return next == .looking ? .looking : .known
    }
  }

  func keep(_ file: FamilyFile) async -> MutationResult<SchoolAnswer<StoredFile>> {
    await messages.give {
      let kept = try await $0.sendAnswerFile(
        body: .multipartForm([
          .file(.init(payload: .init(body: HTTPBody(file.data)), filename: file.name)),
          .input(.init(payload: .init(body: .init(deliveryId: deliveryID)))),
        ])
      ).ok.body.json.data

      return StoredFile(pathname: kept.pathname, proof: kept.proof)
    }
  }

  func hear(_ voice: FamilyFile) async -> MutationResult<SchoolAnswer<SpokenWords>> {
    await messages.give {
      let heard = try await $0.hearMyAnswer(
        body: .multipartForm([
          .file(.init(payload: .init(body: HTTPBody(voice.data)), filename: voice.name)),
          .input(.init(payload: .init(body: .init(deliveryId: deliveryID)))),
        ])
      ).ok.body.json.data

      return SpokenWords(choice: heard.choice, words: heard.words)
    }
  }

  func book(_ slotID: String?, key: UUID) async -> MutationResult<SchoolAnswer<Bool>> {
    await messages.change(key) {
      _ = try await $0.bookMeeting(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(deliveryId: deliveryID, slotId: slotID))
      ).ok
      return true
    }
  }
}

extension ZoonkSchoolsAPI.Components.Schemas.SendAnswerFileOutput {
  fileprivate init(_ file: StoredFile) {
    self.init(pathname: file.pathname, proof: file.proof)
  }
}
