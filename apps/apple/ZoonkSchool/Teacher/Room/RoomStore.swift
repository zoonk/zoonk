import Foundation
import Observation
import ZoonkSchoolsAPI

private typealias WireRoom = ZoonkSchoolsAPI.Components.Schemas.RoomToAsk

/// Saves what a class answered to one question, once its teacher showed the answer.
@MainActor
final class RoomKind: SchoolWaitingKind {
  let name = "room"
  private let client: SchoolsClient

  init(client: SchoolsClient) {
    self.client = client
  }

  func refusedWords(_ label: String) -> LocalizedStringResource {
    LocalizedStringResource(
      "What \(label) answered couldn’t be saved.", table: "Teacher",
      comment: "The variable is a class, such as 6A.")
  }

  func send(
    _ waiting: Waiting<RoomToSend>, as session: AuthenticatedSession
  ) async throws -> Sent<RoomToSend> {
    let room = waiting.content

    try await client.sendLate(session, key: waiting.key) { client, key in
      _ = try await client.saveRoom(
        headers: .init(idempotencyKey: key),
        body: .json(
          .init(
            asked: [
              .init(
                answers: room.answers.map {
                  .init(
                    at: $0.at, choice: $0.choice, enrollmentId: $0.studentID,
                    id: $0.id.uuidString.lowercased(), via: $0.isTapped ? .tap : .card)
                }, hands: room.hands, questionId: room.questionID)
            ], by: room.by, classSubjectId: room.classSubjectID, day: room.day,
            roomId: room.runID.uuidString.lowercased(), sealed: room.sealed, teams: room.teams))
      ).ok
    }

    return .saved
  }
}

/// A teacher asking a whole class, with a signal or without one.
@MainActor
@Observable
final class RoomStore {
  private struct Going {
    let owner: String
    var run: RoomRun
  }

  /// The class being asked on this device.
  private var going: Going?

  @ObservationIgnored private let client: SchoolsClient
  @ObservationIgnored private let sessions: SchoolSessions
  @ObservationIgnored private let kept: KeptThings
  @ObservationIgnored private let waiting: WaitingChanges
  @ObservationIgnored private let kind: RoomKind
  @ObservationIgnored private let keptDay: KeptDay
  @ObservationIgnored private let rooms: SchoolReads<RoomPlace, Room>

  init(
    client: SchoolsClient, cache: SchoolCache, kept: KeptThings, waiting: WaitingChanges,
    kind: RoomKind, keptDay: KeptDay
  ) {
    self.client = client
    sessions = cache.session
    self.kept = kept
    self.waiting = waiting
    self.kind = kind
    self.keptDay = keptDay
    rooms = SchoolReads(client, cache, domains: [.classes]) { try await Self.read($1, from: $0) }
  }

  func room(_ place: RoomPlace) -> Resource<Room> { rooms[place] }

  /// As it's asked today, whenever this device read it.
  func asked(_ room: Room) -> Room { keptDay.today(of: room.classID).map(room.asked) ?? room }

  /// Whether something of one run is only on this device.
  func isWaiting(_ run: RoomRun) -> Bool {
    waiting.own(kind).contains { $0.content.runID == run.id && $0.wasTried }
  }

  /// Nil in a year that's over.
  private static func read(_ place: RoomPlace, from client: ZoonkSchoolsAPI.Client) async throws
    -> Room?
  {
    if let testID = place.testID {
      return try await client.openTestRoom(body: .json(.init(assignmentId: testID))).ok.body.json
        .data.map { Room($0.value1) }
    }

    return try await client.openRoom(
      body: .json(
        .init(classId: place.classID, classSubjectId: place.classSubjectID, skillId: place.skillID))
    ).ok.body.json.data.map { Room($0.value1) }
  }

  /// What this device was in the middle of asking there, or had ready for a room with no signal.
  func restore(_ place: RoomPlace) async {
    guard let owner = sessions.current?.ownerID else { return }

    if going?.owner != owner,
      let left = try? await kept.read(RoomRun.self, prefix: runName(owner)).first,
      going?.owner != owner, sessions.current?.ownerID == owner
    {
      going = Going(owner: owner, run: left)
    }

    guard place.testID == nil, place.skillID == nil,
      let ready = try? await kept.read(Room.self, prefix: readyPrefix(owner)).first(where: {
        $0.classID == place.classID && [nil, $0.classSubjectID].contains(place.classSubjectID)
      }), sessions.current?.ownerID == owner
    else {
      return
    }

    rooms[place].offer(ready)
  }

  /// The one going on for `place`, when it's recent enough to be the same lesson.
  func run(at place: RoomPlace) -> RoomRun? {
    guard let going, going.owner == sessions.current?.ownerID,
      going.run.goesOn(at: place, now: .now)
    else {
      return nil
    }

    return going.run
  }

  func start(_ room: Room, usesCards: Bool, teams: [[String]]) {
    guard let owner = sessions.current?.ownerID,
      let run = RoomRun(room, usesCards: usesCards, teams: teams, at: .now)
    else {
      return
    }

    put(Going(owner: owner, run: run))
  }

  /// Everything done to the run on screen goes through here, so it's kept as it happens and sent as
  /// soon as it can't change.
  func change(_ change: (inout RoomRun) -> Void) {
    guard var going, going.owner == sessions.current?.ownerID else { return }
    let before = going.run
    change(&going.run)
    guard going.run != before else { return }
    going.run.movedAt = .now
    put(going)
    let shown = Set(before.asked.filter(\.isShown).map(\.id))

    for asked in going.run.asked where asked.isShown && !shown.contains(asked.id) {
      send(going.run, asked)
    }
  }

  private func send(_ run: RoomRun, _ asked: AskedQuestion) {
    let change = RoomToSend(run, asked)
    waiting.put(kind, place: change.place, label: run.room.className) { _ in change }
  }

  /// How far the class is this week, with what `run` did for it. Nil with no signal, or no goal.
  func goal(after run: RoomRun) async -> Double? {
    guard let session = sessions.authenticatedSession else { return nil }
    await waiting.sendAll()
    guard !isWaiting(run) else { return nil }

    return try? await client.ask(session) {
      try await $0.seeClassGoal(body: .json(.init(classId: run.room.classID)))
        .ok.body.json.data?.value1.share
    }
  }

  /// Leaves a finished run, so the next opening asks something new.
  func close() {
    guard let going else { return }
    self.going = nil
    kept.forget(runName(going.owner))
  }

  private func put(_ next: Going) {
    going = next
    kept.keep(next.run.withFirstNames, as: runName(next.owner), of: next.owner)
  }

  /// The classes of today and tomorrow, so a room with no signal has questions to ask. Each is read
  /// once a day.
  func keepReady(_ places: [RoomPlace]) async {
    guard let person = sessions.current,
      let ready = try? await kept.read(Room.self, prefix: readyPrefix(person.ownerID))
    else {
      return
    }

    for place in Set(places)
    where !ready.contains(where: {
      $0.classID == place.classID && $0.classSubjectID == place.classSubjectID
        && $0.day == keptDay.today(of: place.classID)
    }) {
      // The next opening tries again.
      guard
        let room = try? await client.ask(
          person.session, { try await Self.read(place, from: $0) }),
        sessions.current?.id == person.id
      else {
        return
      }

      kept.keep(
        room.withFirstNames,
        as: "\(readyPrefix(person.ownerID))\(room.classID):\(room.classSubjectID)",
        of: person.ownerID)
    }
  }

  private func runName(_ owner: String) -> String { "run:\(owner)" }
  private func readyPrefix(_ owner: String) -> String { "ready-room:\(owner):" }
}

extension Room {
  fileprivate init(_ room: ZoonkSchoolsAPI.Components.Schemas.RoomToAsk) {
    self.init(
      classID: room.classId, className: room.className, classSubjectID: room.classSubjectId,
      day: room.day, seenBy: room.seenBy, languages: room.languages, offersCards: room.offersCards,
      students: room.students.map {
        Student(
          id: $0.enrollmentId, personID: $0.personId, name: ShownName($0.name),
          isAway: $0.isAway, number: $0.number)
      },
      subjects: room.subjects.map {
        Choice(id: $0.id, name: $0.name.additionalProperties, key: $0.key)
      },
      skills: room.skills.map {
        Choice(id: $0.id, name: ["en": $0.name], picture: $0.picture?.url)
      },
      lessons: room.lessons.map { Titled(id: $0.id, title: $0.title, picture: $0.picture?.url) },
      topics: room.topics.map { Titled(id: $0.id, title: $0.title, picture: $0.picture?.url) },
      teams: room.teams,
      set: room.set.map {
        Questions(
          title: $0.title, skillID: $0.skillId, testID: $0.testId, sealed: $0.sealed,
          questions: $0.questions.map(RoomQuestion.init))
      })
  }
}

extension RoomQuestion {
  fileprivate init(_ question: ZoonkSchoolsAPI.Components.Schemas.RoomQuestion) {
    self.init(
      id: question.id, question: question.question, context: question.context,
      picture: question.image.map {
        Picture(
          url: $0.value1.url, alt: $0.value1.alt, width: $0.value1.width, height: $0.value1.height)
      },
      // Both read the same drawing, and one newer than this build is left out.
      visual: question.visual.flatMap { visual in
        try? JSONDecoder().decode(LessonVisual.self, from: JSONEncoder().encode(visual.value1))
      }, options: question.isTrueFalse ? nil : question.options, right: question.right,
      level: question.level, reason: question.reason)
  }
}
