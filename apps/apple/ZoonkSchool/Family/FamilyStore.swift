import Foundation
import Observation
import OpenAPIRuntime
import ZoonkSchoolsAPI

typealias StudentNote = ZoonkSchoolsAPI.Components.Schemas.SeeNotesOutput.NotesPayloadPayload
typealias ChildTeacher = ZoonkSchoolsAPI.Components.Schemas.SeeTeachersOutputPayload
typealias ShownWriting = ZoonkSchoolsAPI.Components.Schemas.SeeShownWritingOutput
typealias SharedReport = ZoonkSchoolsAPI.Components.Schemas.OpenReportOutput
typealias SeenFamily = ZoonkSchoolsAPI.Components.Schemas.SeeFamilyOutput
typealias AIChoice = ZoonkSchoolsAPI.Components.Schemas.SeeAiChoiceOutput
typealias AwayReason = ZoonkSchoolsAPI.Components.Schemas.AnnounceAbsenceInput.ReasonPayload
/// Whether the school knows now, or a class has the child today and somebody there reads it first.
typealias SaidAway = ZoonkSchoolsAPI.Components.Schemas.AnnounceAbsenceOutput.NextPayload
typealias FamilyLanguage =
  ZoonkSchoolsAPI.Components.Schemas.ChooseLanguageInput.LanguagePayload

extension DataDomain {
  /// A family's children and what's kept about them.
  static let family = DataDomain.school("family")
}

/// What a family's page about one child shows, besides what their Today already has.
struct ChildDetails: Equatable {
  let days: StudentDays
  /// The last page they wrote that their teacher showed, while they learn to. Nil before one was.
  let writing: ShownWriting?
  /// What a teacher wrote for the family too.
  let notes: [StudentNote]
  /// The school's own day.
  let today: String
  /// What the school shared about how they're doing. Nil before anything was.
  let report: SharedReport?
}

/// What a family keeps about itself for one child, and its yes or no to AI.
struct FamilyDetails: Equatable {
  let family: SeenFamily
  let ai: AIChoice
}

/// What a family asks the office about who picks a child up.
enum AdultAsk: Hashable {
  case add(givenName: String, familyName: String, relation: String)
  case remove(adultID: String)
  /// Takes back what they asked.
  case forget(requestID: String)
}

/// What the school did with the days a family just said, for the page they come back to.
@MainActor
@Observable
final class ToldSchool {
  var said: (childID: String, next: SaidAway)?
}

/// A family's own children, asked and changed.
@MainActor
final class FamilyStore {
  typealias Answer<Value: Sendable> = MutationResult<SchoolAnswer<Value>>

  private static let fresh = Duration.seconds(60)
  private static let largestPaper = 20_000_000

  private let client: SchoolsClient
  private let cache: SchoolCache
  private var children: [String: Resource<ChildDetails>] = [:]
  private var kept: [String: Resource<FamilyDetails>] = [:]
  let told = ToldSchool()
  /// Whom they can write to about each child.
  private let teaching: SchoolReads<String, [ChildTeacher]>

  init(client: SchoolsClient, cache: SchoolCache) {
    self.client = client
    self.cache = cache
    teaching = SchoolReads(client, cache, domains: [.family]) {
      try await $0.seeTeachers(body: .json(.init(personId: $1))).ok.body.json.data
    }
  }

  func teachers(_ childID: String) -> Resource<[ChildTeacher]> { teaching[childID] }

  func child(_ id: String) -> Resource<ChildDetails> {
    if let known = children[id] { return known }

    let read = cache.resource(audience: .signedIn, domains: [.family], maxAge: Self.fresh) {
      [client] session in
      async let days = client.ask(session) {
        try await $0.seeStudentDays(body: .json(.init(personId: id))).ok.body.json.data
      }
      async let writing = client.ask(session) {
        try await $0.seeShownWriting(body: .json(.init(personId: id))).ok.body.json.data?.value1
      }
      async let notes = client.ask(session) {
        try await $0.seeNotes(body: .json(.init(personId: id))).ok.body.json.data
      }
      async let report = client.ask(session) {
        try await $0.openReport(body: .json(.init(personId: id))).ok.body.json.data?.value1
      }

      let told = try await notes
      return ChildDetails(
        days: try await days, writing: try await writing, notes: told.notes, today: told.today,
        report: try await report)
    }
    children[id] = read
    return read
  }

  func details(_ childID: String) -> Resource<FamilyDetails> {
    if let known = kept[childID] { return known }

    let read = cache.resource(audience: .signedIn, domains: [.family], maxAge: Self.fresh) {
      [client] session in
      async let family = client.ask(session) {
        try await $0.seeFamily(body: .json(.init(personId: childID))).ok.body.json.data
      }
      async let ai = client.ask(session) {
        try await $0.seeAiChoice(body: .json(.init(personId: childID))).ok.body.json.data
      }

      return FamilyDetails(family: try await family, ai: try await ai)
    }
    kept[childID] = read
    return read
  }

  /// What the school shared, as the paper another school asks for.
  func reportCard(_ childID: String) async -> Data? {
    let printed = await cache.change { [client] session in
      try await client.ask(session) {
        try await Data(
          collecting: $0.printPapers(
            body: .json(.init(value2: .init(personId: childID)))
          ).ok.body.pdf, upTo: Self.largestPaper)
      }
    }

    return if case .done(.done(let data)) = printed { data } else { nil }
  }

  /// The day says it too, and a message that asked about it may be answered.
  func sayAway(
    _ childID: String, reason: AwayReason, starts: String, ends: String, words: String, key: UUID
  ) async -> Answer<SaidAway> {
    await change(key, also: [.messages, .today]) {
      try await $0.announceAbsence(
        headers: .init(idempotencyKey: $1),
        body: .json(
          .init(
            endsOn: ends, personId: childID, reason: reason, startsOn: starts, words: words))
      ).ok.body.json.data.next
    }
  }

  /// She's coming after all.
  func takeBackAway(_ childID: String, starts: String, ends: String, key: UUID) async
    -> Answer<Bool>
  {
    await change(key, also: [.messages, .today]) {
      _ = try await $0.takeBackAbsence(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(endsOn: ends, personId: childID, startsOn: starts))
      ).ok
      return true
    }
  }

  /// The copy its talk opens by.
  func write(_ words: String, to teacherID: String, about childID: String, key: UUID) async
    -> Answer<String>
  {
    await change(key, also: [.messages]) {
      try await $0.writeToTeacher(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(personId: childID, teacherId: teacherID, words: words))
      ).ok.body.json.data.deliveryId
    }
  }

  func removeContact(_ contactID: String, of childID: String, key: UUID) async -> Answer<Bool> {
    await change(key) {
      _ = try await $0.removeOwnContact(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(personId: childID, contactId: contactID))
      ).ok
      return true
    }
  }

  /// Where the code went, partly hidden. It asks for a code only, so nothing is read again.
  func askNewContact(_ address: String, for childID: String) async -> Answer<String> {
    await cache.change { [client] session in
      try await client.ask(session) {
        try await $0.askForNewContact(
          body: .json(.init(personId: childID, address: address))
        ).ok.body.json.data.sentTo
      }
    }
  }

  func proveNewContact(_ address: String, code: String, for childID: String) async -> Answer<Bool> {
    await change(UUID()) { client, _ in
      _ = try await client.proveNewContact(
        body: .json(.init(personId: childID, address: address, code: code))
      ).ok
      return true
    }
  }

  func ask(_ ask: AdultAsk, for childID: String, key: UUID) async -> Answer<Bool> {
    await change(key) {
      _ = try await $0.askForAdult(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(personId: childID, ask: .init(ask)))
      ).ok
      return true
    }
  }

  func choose(_ language: FamilyLanguage, for childID: String, key: UUID) async -> Answer<Bool> {
    await change(key, also: [.messages]) {
      _ = try await $0.chooseLanguage(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(personId: childID, language: language))
      ).ok
      return true
    }
  }

  /// Nil takes back what they asked.
  func correctAlert(_ words: String?, for childID: String, key: UUID) async -> Answer<Bool> {
    await change(key) {
      _ = try await $0.askToCorrectAlert(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(personId: childID, words: words))
      ).ok
      return true
    }
  }

  func sayAI(_ mayUse: Bool, for childID: String, key: UUID) async -> Answer<Bool> {
    await change(key) {
      _ = try await $0.sayAiChoice(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(personId: childID, mayUse: mayUse))
      ).ok
      return true
    }
  }

  private func change<Value: Sendable>(
    _ key: UUID, also domains: Set<DataDomain> = [],
    _ operation: (ZoonkSchoolsAPI.Client, String) async throws -> Value
  ) async -> Answer<Value> {
    await cache.change(invalidating: domains.union([.family])) { [client] session in
      try await client.change(session, key: key, operation)
    }
  }
}

extension ZoonkSchoolsAPI.Components.Schemas.AskForAdultInput.AskPayload {
  fileprivate init(_ ask: AdultAsk) {
    switch ask {
    case .add(let givenName, let familyName, let relation):
      self.init(
        value1: .init(
          familyName: familyName.isEmpty ? nil : familyName, givenName: givenName,
          relation: relation))
    case .remove(let id): self.init(value2: .init(adultId: id))
    case .forget(let id): self.init(value3: .init(forget: id))
    }
  }
}
