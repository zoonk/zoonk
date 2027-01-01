import Foundation
import ZoonkSchoolsAPI

typealias MessageRecipients = ZoonkSchoolsAPI.Components.Schemas.SeeRecipientsOutput
typealias SentMessage = ZoonkSchoolsAPI.Components.Schemas.SeeSentMessageOutput
typealias OfferedMeetings = ZoonkSchoolsAPI.Components.Schemas.ListMyMeetingsOutput
typealias OfferedMeeting = ZoonkSchoolsAPI.Components.Schemas.ListMyMeetingsOutputPayload
typealias MeetingsToOffer = ZoonkSchoolsAPI.Components.Schemas.OfferMeetingsInput
typealias WireAsks = ZoonkSchoolsAPI.Components.Schemas.MessageAsks

/// Where a message goes.
typealias FoundPeople = ZoonkSchoolsAPI.Components.Schemas.FindPeopleOutput

/// A name somebody typed, at one school.
struct PeopleSearch: Hashable, Sendable {
  let schoolID: String
  let typed: String
}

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
  /// A school's people by what's typed: a student's own name, or an adult's of theirs.
  let people: SchoolReads<PeopleSearch, FoundPeople>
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
    people = SchoolReads(client, cache, domains: [.students]) {
      try await $0.findPeople(body: .json(.init(schoolId: $1.schoolID, typed: $1.typed)))
        .ok.body.json.data
    }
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
  func send(_ message: MessageDraft.Message, to: MessageTo, key: UUID) async
    -> MutationResult<SchoolAnswer<String>>
  {
    let sent = await cache.change(invalidating: [.messages]) { [client] session in
      try await client.change(session, key: key) { client, key in
        switch to {
        case .school(let id):
          try await client.sendToSchool(
            headers: .init(idempotencyKey: key),
            body: .json(
              .init(
                asks: message.wireAsks.map { .init(value1: $0) }, words: message.words,
                schoolId: id))
          ).ok.body.json.data.deliveryId
        case .schoolClass(let id):
          try await client.sendMessage(
            headers: .init(idempotencyKey: key),
            body: .json(
              .init(
                asks: message.wireAsks.map { .init(value1: $0) }, words: message.words,
                classId: id, personIds: message.studentIDs))
          ).ok.body.json.data.deliveryId
        }
      }
    }

    // They're asked to look at whom it's for again, which takes the list as it is now.
    if case .done(.refused(let refusal)) = sent, refusal.reason == "classChanged",
      case .schoolClass(let id) = to
    {
      recipients[id].invalidate()
    }

    return sent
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

extension MessageDraft.Recipients {
  init(_ read: MessageRecipients) {
    self.init(
      students: read.students.map {
        .init(id: $0.personId, name: $0.name, adults: $0.adults, languages: $0.languages)
      }, groups: read.groups.map { .init(id: $0.id, studentIDs: $0.personIds) })
  }
}

extension MessageDraft.Message {
  fileprivate var wireAsks: WireAsks? {
    switch asks {
    case .nothing: nil
    case .yesNo: WireAsks(value1: .init(kind: .yesNo))
    case .signature: WireAsks(value1: .init(kind: .signature))
    case .file: WireAsks(value1: .init(kind: .file))
    case .choice: WireAsks(value2: .init(kind: .choice, options: answers))
    }
  }
}
