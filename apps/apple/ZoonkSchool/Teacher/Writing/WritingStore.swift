import Foundation
import ZoonkSchoolsAPI

typealias MessageRecipients = ZoonkSchoolsAPI.Components.Schemas.SeeRecipientsOutput
typealias SentMessage = ZoonkSchoolsAPI.Components.Schemas.SeeSentMessageOutput
typealias OfferedMeetings = ZoonkSchoolsAPI.Components.Schemas.ListMyMeetingsOutput
typealias MeetingsToOffer = ZoonkSchoolsAPI.Components.Schemas.OfferMeetingsInput
typealias WireAsks = ZoonkSchoolsAPI.Components.Schemas.MessageAsks

extension DataDomain {
  static let messages = DataDomain.school("messages")
}

/// Where a message goes.
enum MessageTo: Hashable {
  case school(String)
  case schoolClass(String)
}

/// What the staff write to families: a message to many, who read it, and the times a teacher can
/// meet.
@MainActor
final class WritingStore {
  /// By class.
  let recipients: SchoolReads<String, MessageRecipients>
  /// By any of its deliveries.
  let sent: SchoolReads<String, SentMessage>
  /// Every time this person offered, at each school they work at.
  let meetings: Resource<OfferedMeetings>

  private let client: SchoolsClient
  private let cache: SchoolCache

  init(client: SchoolsClient, cache: SchoolCache) {
    self.client = client
    self.cache = cache
    // Families read a message and take a time while the page is open.
    let fresh = Duration.seconds(60)
    recipients = SchoolReads(client, cache, domains: [.classes, .messages]) {
      try await $0.seeRecipients(body: .json(.init(classId: $1))).ok.body.json.data
    }
    sent = SchoolReads(client, cache, domains: [.messages], maxAge: fresh) {
      try await $0.seeSentMessage(body: .json(.init(deliveryId: $1))).ok.body.json.data
    }
    meetings = cache.resource(audience: .signedIn, domains: [.messages], maxAge: fresh) { session in
      try await client.ask(session) {
        try await $0.listMyMeetings(body: .json(.init())).ok.body.json.data
      }
    }
  }

  /// Its first delivery, which opens it.
  func send(_ draft: MessageDraft, to: MessageTo, key: UUID) async
    -> MutationResult<SchoolAnswer<String>>
  {
    await cache.change(invalidating: [.messages]) { [client] session in
      try await client.change(session, key: key) { client, key in
        switch to {
        case .school(let id):
          try await client.sendToSchool(
            headers: .init(idempotencyKey: key),
            body: .json(
              .init(
                asks: draft.wireAsks.map { .init(value1: $0) }, words: draft.wordsToSend,
                schoolId: id))
          ).ok.body.json.data.deliveryId
        case .schoolClass(let id):
          try await client.sendMessage(
            headers: .init(idempotencyKey: key),
            body: .json(
              .init(
                asks: draft.wireAsks.map { .init(value1: $0) }, words: draft.wordsToSend,
                classId: id, personIds: draft.chosenIDs))
          ).ok.body.json.data.deliveryId
        }
      }
    }
  }

  /// Before it leaves, which it does in a moment.
  func takeBack(_ deliveryID: String, key: UUID) async -> MutationResult<SchoolAnswer<Bool>> {
    await cache.change(invalidating: [.messages]) { [client] session in
      try await client.change(session, key: key) { client, key in
        _ = try await client.takeBackMessage(
          headers: .init(idempotencyKey: key), body: .json(.init(deliveryId: deliveryID))
        ).ok
        return true
      }
    }
  }

  func offer(_ times: MeetingsToOffer, key: UUID) async -> MutationResult<SchoolAnswer<Bool>> {
    await cache.change(invalidating: [.messages]) { [client] session in
      try await client.change(session, key: key) { client, key in
        _ = try await client.offerMeetings(
          headers: .init(idempotencyKey: key), body: .json(times)
        ).ok
        return true
      }
    }
  }

  func cancel(_ slotID: String, key: UUID) async -> MutationResult<SchoolAnswer<Bool>> {
    await cache.change(invalidating: [.messages]) { [client, meetings] session in
      try await client.change(session, key: key) { client, key in
        _ = try await client.cancelMeeting(
          headers: .init(idempotencyKey: key), body: .json(.init(slotId: slotID))
        ).ok
      }
      meetings.update { $0.filter { $0.id != slotID } }
      return true
    }
  }
}

extension MessageDraft {
  init(_ recipients: MessageRecipients, about personID: String?) {
    self.init(
      students: recipients.students.map {
        Student(id: $0.personId, name: $0.name, languages: $0.languages)
      }, groups: recipients.groups.map { Group(id: $0.id, studentIDs: $0.personIds) },
      about: personID)
  }

  fileprivate var wireAsks: WireAsks? {
    switch asks {
    case .nothing: nil
    case .yesNo: WireAsks(value1: .init(kind: .yesNo))
    case .signature: WireAsks(value1: .init(kind: .signature))
    case .file: WireAsks(value1: .init(kind: .file))
    case .choice: WireAsks(value2: .init(kind: .choice, options: answersToSend))
    }
  }
}
