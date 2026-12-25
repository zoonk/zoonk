import Foundation
import ZoonkSchoolsAPI

private typealias WireRoll = ZoonkSchoolsAPI.Components.Schemas.SeeRollOutput
private typealias WireMark = ZoonkSchoolsAPI.Components.Schemas.RollMark
typealias WireKeptDay = ZoonkSchoolsAPI.Components.Schemas.OpenKeptDayOutput

extension DataDomain {
  static let attendance = DataDomain.school("attendance")
  static let classes = DataDomain.school("classes")
}

/// Saves a class's attendance whenever it gets there.
@MainActor
final class RollKind: SchoolWaitingKind {
  let name = "roll"
  /// Puts what the school now has on the screens drawn from before.
  var whenSaved: (RollToSend, SavedRoll) -> Void = { _, _ in }
  private let client: SchoolsClient

  init(client: SchoolsClient) {
    self.client = client
  }

  func refusedWords(_ label: String) -> LocalizedStringResource {
    LocalizedStringResource(
      "\(label)’s attendance couldn’t be saved. Take it again.", table: "Teacher",
      comment: "The variable is a class, such as 6A.")
  }

  func isReady(_ content: RollOnDevice) -> Bool { content.isReady }

  func send(
    _ waiting: Waiting<RollOnDevice>, as session: AuthenticatedSession
  ) async throws -> Sent<RollOnDevice> {
    let roll = waiting.content

    do {
      let output = try await client.sendLate(session, key: waiting.key) { client, key in
        try await client.takeAttendance(
          headers: .init(idempotencyKey: key), body: .json(.init(roll.input))
        ).ok.body.json.data
      }
      let saved = SavedRoll(
        marks: marks(output.marks), revision: output.revision, here: output.here, of: output.of,
        unseen: output.unseen.map { .init(id: $0.enrollmentId, name: $0.name) })
      whenSaved(roll.input, saved)
      return roll.asking(saved).map(Sent.asks) ?? .saved
    } catch let refusal as SchoolRefusal where refusal.reason == "changed" {
      guard let now = refusal.now, let theirs = try? Roll(now) else { throw refusal }
      return .asks(roll.asking(theirs))
    }
  }
}

/// Who's in each class, and what this device still has to send of it.
@MainActor
final class AttendanceStore {
  private let cache: SchoolCache
  private let today: TodayStore
  private let waiting: WaitingChanges
  private let kind: RollKind
  private let rolls: SchoolReads<RollPlace, Roll>
  private let keptDay: KeptDay

  init(
    client: SchoolsClient, cache: SchoolCache, today: TodayStore, waiting: WaitingChanges,
    kind: RollKind, keptDay: KeptDay
  ) {
    self.cache = cache
    self.today = today
    self.waiting = waiting
    self.kind = kind
    self.keptDay = keptDay
    rolls = SchoolReads(client, cache, domains: [.attendance]) { client, place in
      Roll(
        try await client.seeRoll(
          body: .json(.init(classId: place.classID, day: place.day, slot: place.slot))
        ).ok.body.json.data)
    }
  }

  /// What this device still has to send, of whoever is signed in.
  var onDevice: [Waiting<RollOnDevice>] { waiting.own(kind) }

  /// With no day it's today's, which is another one once midnight has passed.
  func roll(_ place: RollPlace) -> Resource<Roll> {
    var place = place
    place.day = place.day ?? keptDay.today(of: place.classID)
    let resource = rolls[place]
    // What this device kept of today's classes, for a room with no signal.
    if let kept = keptDay.rolls.first(where: { $0.isAt(place) }) { resource.offer(kept) }
    return resource
  }

  /// The device keeps it first and then sends it.
  func take(_ roll: RollOnDevice, of className: String) {
    waiting.put(kind, place: roll.place, label: className) { roll.after($0) }
  }

  func answer(_ asked: Waiting<RollOnDevice>, _ marks: RollMarks) {
    waiting.put(kind, place: asked.place, label: asked.label) { _ in asked.content.answered(marks) }
  }

  func settle(_ input: RollToSend, _ saved: SavedRoll) {
    for roll in rolls.all.values where roll.value?.classID == input.classID {
      roll.update { $0.settled(by: input, saved) }
    }

    today.settle(input, here: saved.here, of: saved.of)
    cache.invalidate([.classes])
  }
}

private func marks(_ wire: [WireMark]) -> RollMarks {
  RollMarks(wire.map { ($0.enrollmentId, $0.code) }) { $1 }
}

extension ZoonkSchoolsAPI.Components.Schemas.TakeAttendanceInput {
  fileprivate init(_ roll: RollToSend) {
    func wire(_ marks: RollMarks) -> [WireMark] {
      marks.sorted { $0.key < $1.key }.map { .init(code: $0.value, enrollmentId: $0.key) }
    }

    self.init(
      by: roll.by, classId: roll.classID, classSubjectId: roll.classSubjectID, day: roll.day,
      earlier: roll.earlier.map { $0.uuidString.lowercased() }, marks: wire(roll.marks),
      seen: .init(
        marks: wire(roll.seen.marks), revision: roll.seen.revision, students: roll.seen.students),
      slot: roll.slot, takenAt: roll.takenAt)
  }
}

extension ShownName {
  init(_ name: ZoonkSchoolsAPI.Components.Schemas.ShownName) {
    self.init(full: name.full, initials: name.initials, kept: name.kept, short: name.short)
  }
}

extension Roll {
  /// What the school has now, as a refusal carries it.
  fileprivate init(_ now: JSONValue) throws {
    self.init(try JSONDecoder().decode(WireRoll.self, from: JSONEncoder().encode(now)))
  }

  init(_ roll: ZoonkSchoolsAPI.Components.Schemas.SeeRollOutput) {
    self.init(
      classID: roll.classId, className: roll.className, day: roll.day, today: roll.today,
      yearStarts: roll.yearStarts, every: Every(rawValue: roll.every.rawValue) ?? .day,
      codes: roll.codes.map {
        RollCode(
          key: $0.key, label: $0.label.additionalProperties,
          meaning: RollCode.Meaning(rawValue: $0.meaning.rawValue) ?? .unknown)
      },
      languages: roll.languages, canChange: roll.canChange, hasCards: roll.hasCards,
      isOpen: roll.isOpen, revision: roll.revision, seenBy: roll.seenBy, takenBy: roll.takenBy,
      slot: roll.slot.map {
        Slot(
          slot: $0.slot, classSubjectID: $0.classSubjectId, isTaken: $0.isTaken, starts: $0.starts,
          subjectName: $0.subjectName?.additionalProperties)
      },
      slots: roll.slots.map {
        Slot(
          slot: $0.slot, classSubjectID: $0.classSubjectId, isTaken: $0.isTaken, starts: $0.starts,
          subjectName: $0.subjectName?.additionalProperties)
      },
      students: roll.students.map {
        Student(
          id: $0.enrollmentId, personID: $0.personId, name: ShownName($0.name), number: $0.number,
          code: $0.code, alerts: $0.alerts, isFound: $0.found != nil, foundWords: $0.found?.words,
          told: $0.told.map { .init(comesLater: $0.comesLater, words: $0.words) })
      })
  }
}
