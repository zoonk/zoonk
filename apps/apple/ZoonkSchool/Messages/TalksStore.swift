import Foundation
import Observation
import OpenAPIRuntime
import ZoonkSchoolsAPI

typealias ListedTalk = ZoonkSchoolsAPI.Components.Schemas.ListTalksOutputPayload
typealias MessageAudience = ZoonkSchoolsAPI.Components.Schemas.MessageAudience
typealias SeenTalk = ZoonkSchoolsAPI.Components.Schemas.SeeThreadOutput
typealias SaidMessage = SeenTalk.MessagesPayloadPayload

extension DataDomain {
  /// Talks, what's in each and what waits for an answer.
  static let messages = DataDomain.school("messages")
}

/// Talks between a school and its families, which the staff and a family read alike.
@MainActor
@Observable
final class TalksStore {
  /// An answer is often waited for with the phone in hand.
  private static let fresh = Duration.seconds(60)
  /// A voice at most a minute and a half long is well under it.
  private static let mostVoice = 5_000_000

  /// The last one said something in first.
  let talks: Resource<[ListedTalk]>

  @ObservationIgnored private var threads: [String: Resource<SeenTalk>] = [:]
  private let client: SchoolsClient
  private let cache: SchoolCache

  init(client: SchoolsClient, cache: SchoolCache) {
    self.client = client
    self.cache = cache
    talks = cache.resource(
      audience: .signedIn, domains: [.messages], maxAge: Self.fresh, isEmpty: \.isEmpty
    ) { session in
      try await client.ask(session) {
        try await $0.listTalks(body: .json(.init())).ok.body.json.data
      }
    }
  }

  /// By any message of it.
  func talk(_ deliveryID: String) -> Resource<SeenTalk> {
    if let known = threads[deliveryID] { return known }

    let read = cache.resource(audience: .signedIn, domains: [.messages], maxAge: Self.fresh) {
      [client] session in
      try await client.ask(session) {
        try await $0.seeThread(body: .json(.init(deliveryId: deliveryID))).ok.body.json.data
      }
    }
    threads[deliveryID] = read
    return read
  }

  /// Says these were read, and takes the talk's mark off the list, whose row is by the newest message
  /// it had. Nobody is told when it fails: the next opening says it again.
  func read(_ deliveryIDs: [String], in talk: SeenTalk) async {
    for id in deliveryIDs {
      _ = await cache.change { [client] session in
        try await client.change(session) {
          _ = try await $0.openMessage(
            headers: .init(idempotencyKey: $1), body: .json(.init(deliveryId: id))
          ).ok
        }
      }
    }

    let said = Set(talk.messages.map(\.deliveryId))
    talks.update { all in
      all.map { row in
        guard said.contains(row.id) else { return row }
        var read = row
        read.isNew = false
        return read
      }
    }
  }

  func write(_ words: String, in deliveryID: String, key: UUID) async
    -> MutationResult<SchoolAnswer<Bool>>
  {
    await cache.change(invalidating: [.messages]) { [client] session in
      try await client.change(session, key: key) {
        _ = try await $0.writeInTalk(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(deliveryId: deliveryID, words: words))
        ).ok
        return true
      }
    }
  }

  /// Kept nowhere: a child's family says things in it that nobody else should find on this phone.
  func voice(_ deliveryID: String) async -> Data? {
    let heard = await cache.change { [client] session in
      try await client.ask(session) {
        try await Data(
          collecting: $0.openMessageFile(
            path: .init(deliveryId: deliveryID, which: "said")
          ).ok.body.binary, upTo: Self.mostVoice)
      }
    }

    return if case .done(.done(let data)) = heard { data } else { nil }
  }
}
