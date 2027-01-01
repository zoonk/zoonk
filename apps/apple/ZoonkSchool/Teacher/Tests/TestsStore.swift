import Foundation
import OpenAPIRuntime
import ZoonkSchoolsAPI

typealias ClassWork = ZoonkSchoolsAPI.Components.Schemas.SeeClassWorkOutput

extension DataDomain {
  static let work = DataDomain.school("work")
}

/// Sends one page of a test this device read.
@MainActor
final class SheetKind: SchoolWaitingKind {
  let name = "sheet"
  /// Told each time the school has another page.
  var whenSaved: () -> Void = {}
  private let client: SchoolsClient

  init(client: SchoolsClient) {
    self.client = client
  }

  func refusedWords(_ label: String) -> LocalizedStringResource {
    LocalizedStringResource(
      "A test from \(label) wasn’t saved. Read it again.", table: "Teacher",
      comment: "The variable is a class, such as 6A.")
  }

  func send(
    _ waiting: Waiting<SheetOnDevice>, as session: AuthenticatedSession
  ) async throws -> Sent<SheetOnDevice> {
    let sheet = waiting.content

    try await client.sendLate(session, key: waiting.key) { client, key in
      _ = try await client.sendTestSheet(
        headers: .init(idempotencyKey: key),
        body: .multipartForm(Self.form(of: sheet))
      ).ok
    }

    whenSaved()
    return .saved
  }

  /// Its marks, and what was written in its boxes, each picture named by its question.
  private static func form(of sheet: SheetOnDevice) throws
    -> MultipartBody<ZoonkSchoolsAPI.Operations.SendTestSheet.Input.Body.MultipartFormPayload>
  {
    let input = ZoonkSchoolsAPI.Components.Schemas.SendTestSheetInput(
      answers: sheet.answers.map {
        .init(
          choice: $0.choice, id: $0.id.uuidString.lowercased(), isBoth: $0.isBoth,
          questionId: $0.questionID)
      }, assignmentId: sheet.assignmentID, at: sheet.at, by: sheet.by,
      enrollmentId: sheet.studentID, sheet: sheet.sheet)
    let files = sheet.pictures.sorted { $0.key < $1.key }.map { question, picture in
      ZoonkSchoolsAPI.Operations.SendTestSheet.Input.Body.MultipartFormPayload.file(
        .init(payload: .init(body: HTTPBody(picture)), filename: question))
    }

    return MultipartBody([.input(.init(payload: .init(body: input)))] + files)
  }
}

/// What a class was given, and a test's pile of answer sheets.
@MainActor
final class TestsStore {
  /// By class.
  let work: SchoolReads<String, ClassWork>

  private let client: SchoolsClient
  private let cache: SchoolCache
  private let kept: KeptThings
  private let waiting: WaitingChanges
  private let kind: SheetKind
  private let piles: SchoolReads<String, Pile>

  init(
    client: SchoolsClient, cache: SchoolCache, kept: KeptThings, waiting: WaitingChanges,
    kind: SheetKind
  ) {
    self.client = client
    self.cache = cache
    self.kept = kept
    self.waiting = waiting
    self.kind = kind
    work = SchoolReads(client, cache, domains: [.work]) {
      try await $0.seeClassWork(body: .json(.init(classId: $1))).ok.body.json.data
    }
    // A pile being read goes on from its own screen, so no other change reads it again.
    piles = SchoolReads(client, cache, domains: []) { [kept, sessions = cache.session] client, id in
      let person = sessions.current
      guard
        let output = try await client.seePile(body: .json(.init(assignmentId: id))).ok.body.json
          .data?.value1
      else {
        return nil
      }

      let pile = Pile(output, assignmentID: id)
      // They may have signed out meanwhile, and then nothing of theirs is written again.
      if let person, sessions.current?.id == person.id {
        kept.keep(
          pile.withFirstNames, as: Self.name(person.ownerID, id), of: person.ownerID)
      }
      return pile
    }
  }

  /// Empty when it isn't on paper, or isn't theirs to read.
  func pile(_ assignmentID: String) -> Resource<Pile> { piles[assignmentID] }

  /// What this device had of a pile it opened before, to read it in a room with no signal.
  func restore(_ assignmentID: String) async {
    guard let owner = cache.session.current?.ownerID,
      let pile = try? await kept.read(Pile.self, prefix: Self.name(owner, assignmentID)).first,
      cache.session.current?.ownerID == owner
    else {
      return
    }

    piles[assignmentID].offer(pile)
  }

  /// The pages of one test read here that the school doesn't have.
  func onDevice(_ assignmentID: String) -> [Waiting<SheetOnDevice>] {
    waiting.own(kind).filter { $0.content.assignmentID == assignmentID }
  }

  /// The sheets of one test the school turned down, each with its change's key.
  func refused(_ assignmentID: String) -> [UUID: Int] {
    Dictionary(
      waiting.refused.filter { $0.kind == kind.name }.compactMap { change in
        SheetOnDevice.sheet(of: change.place, in: assignmentID).map { (change.id, $0) }
      }
    ) { $1 }
  }

  func send(_ sheet: SheetOnDevice, of pile: Pile) {
    waiting.put(kind, place: sheet.place, label: pile.className) { _ in sheet }
  }

  /// Which test a sheet that got into the pile is from. Nil for nobody's here.
  func findOther(in school: String, number: Int) async -> (className: String, title: String)? {
    guard let session = cache.session.authenticatedSession,
      let found = try? await client.ask(
        session,
        {
          try await $0.listTestsByNumber(body: .json(.init(number: number, schoolId: school)))
            .ok.body.json.data.found
        })
    else {
      return nil
    }

    return (found.className, found.title)
  }

  /// The school has another page. A pile being read goes on from its own screen.
  func settle() {
    cache.invalidate([.classes, .work])
    for pile in piles.all.values { pile.invalidate(rereadsWhileShown: false) }
  }

  private static func name(_ owner: String, _ assignmentID: String) -> String {
    "pile:\(owner):\(assignmentID)"
  }
}

extension Pile {
  fileprivate init(
    _ pile: ZoonkSchoolsAPI.Components.Schemas.SeePileOutput, assignmentID: String
  ) {
    self.init(
      assignmentID: assignmentID, className: pile.className, schoolID: pile.schoolId,
      seenBy: pile.seenBy, number: pile.number, paper: pile.paper == .letter ? .letter : .a4,
      isFirst: pile.isFirst,
      layouts: pile.layouts.additionalProperties.mapValues { rows in
        rows.map {
          Row(
            questionID: $0.questionId, choices: $0.choices,
            boxHeight: $0.boxHeight.map(Double.init),
            right: $0.right)
        }
      },
      sheets: pile.sheets.map {
        Sheet(
          number: $0.number, variant: $0.variant, studentID: $0.enrollmentId, rowsRead: $0.rowsRead)
      },
      students: pile.students.map {
        Student(id: $0.enrollmentId, personID: $0.personId, name: ShownName($0.name))
      })
  }
}
