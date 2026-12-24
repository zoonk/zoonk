import Foundation
import ZoonkSchoolsAPI

typealias SchoolClasses = ZoonkSchoolsAPI.Components.Schemas.ListClassesOutput
typealias SeenClass = ZoonkSchoolsAPI.Components.Schemas.SeeClassOutput
typealias ClassLearning = ZoonkSchoolsAPI.Components.Schemas.SeeClassLearningOutput
typealias SkillState = ZoonkSchoolsAPI.Components.Schemas.SkillState
typealias SeenPerson = ZoonkSchoolsAPI.Components.Schemas.SeePersonOutput
typealias StudentLearning = ZoonkSchoolsAPI.Components.Schemas.SeeStudentLearningOutput
typealias StudentDays = ZoonkSchoolsAPI.Components.Schemas.SeeStudentDaysOutput
typealias StudentNotes = ZoonkSchoolsAPI.Components.Schemas.SeeNotesOutput
typealias StudentFamily = ZoonkSchoolsAPI.Components.Schemas.SeeStudentFamilyOutput

extension DataDomain {
  static let students = DataDomain.school("students")
}

/// Something that just happened with a student, for whoever teaches them and, if `familySees`, for
/// their family.
struct NewNote: Hashable {
  let personID: String
  let kind: String
  let words: String
  let familySees: Bool
}

/// What a teacher opens of a class and of one student. Each part is a read of its own, which its place
/// answers when it's theirs to see.
@MainActor
final class ClassesStore {
  /// By school.
  let lists: SchoolReads<String, SchoolClasses>
  let classes: SchoolReads<String, SeenClass>
  /// How a class is doing in one of its subjects, by that subject.
  let learning: SchoolReads<String, ClassLearning>
  let people: SchoolReads<String, SeenPerson>
  let knows: SchoolReads<String, StudentLearning>
  let days: SchoolReads<String, StudentDays>
  let notes: SchoolReads<String, StudentNotes>
  let families: SchoolReads<String, StudentFamily>

  private let client: SchoolsClient
  private let cache: SchoolCache

  init(client: SchoolsClient, cache: SchoolCache) {
    self.client = client
    self.cache = cache
    lists = SchoolReads(client, cache, domains: [.classes]) {
      try await $0.listClasses(body: .json(.init(schoolId: $1))).ok.body.json.data
    }
    classes = SchoolReads(client, cache, domains: [.classes]) {
      try await $0.seeClass(body: .json(.init(classId: $1))).ok.body.json.data
    }
    learning = SchoolReads(client, cache, domains: [.classes]) {
      try await $0.seeClassLearning(body: .json(.init(classSubjectId: $1))).ok.body.json.data
    }
    people = SchoolReads(client, cache, domains: [.students]) {
      try await $0.seePerson(body: .json(.init(personId: $1))).ok.body.json.data
    }
    knows = SchoolReads(client, cache, domains: [.students]) {
      try await $0.seeStudentLearning(body: .json(.init(personId: $1))).ok.body.json.data
    }
    days = SchoolReads(client, cache, domains: [.attendance]) {
      try await $0.seeStudentDays(body: .json(.init(personId: $1))).ok.body.json.data
    }
    notes = SchoolReads(client, cache, domains: [.students]) {
      try await $0.seeNotes(body: .json(.init(personId: $1))).ok.body.json.data
    }
    families = SchoolReads(client, cache, domains: [.students]) {
      try await $0.seeStudentFamily(body: .json(.init(personId: $1))).ok.body.json.data
    }
  }

  /// Its id, to take it back with.
  func save(_ note: NewNote, key: UUID) async -> MutationResult<SchoolAnswer<String>> {
    await cache.change(invalidating: [.students]) { [client] session in
      try await client.change(session, key: key) { client, key in
        try await client.saveNote(
          headers: .init(idempotencyKey: key),
          body: .json(
            .init(
              familySees: note.familySees, kind: note.kind, personId: note.personID,
              words: note.words))
        ).ok.body.json.data.id
      }
    }
  }

  func remove(note: String, of person: String, key: UUID) async
    -> MutationResult<SchoolAnswer<Bool>>
  {
    await cache.change(invalidating: [.students]) { [client] session in
      try await client.change(session, key: key) { client, key in
        _ = try await client.removeNote(
          headers: .init(idempotencyKey: key),
          body: .json(.init(personId: person, noteId: note))
        ).ok
        return true
      }
    }
  }
}
