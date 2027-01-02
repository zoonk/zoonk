import Foundation
import ZoonkSchoolsAPI

typealias LanguagePlace = ZoonkSchoolsAPI.Components.Schemas.SeeLanguageStudentOutput

/// One student in one course of a class.
struct LanguagePlaceKey: Hashable, Sendable {
  let subjectID: String
  let courseID: String
  let personID: String
}

/// A class that learns a language: everybody's minutes by week, and where each of them is.
@MainActor
final class LanguageStore {
  /// By the class's subject, this week first.
  let weeks: SchoolReads<String, LanguageWeeks>
  let places: SchoolReads<LanguagePlaceKey, LanguagePlace>

  private let client: SchoolsClient
  private let cache: SchoolCache

  init(client: SchoolsClient, cache: SchoolCache) {
    self.client = client
    self.cache = cache
    weeks = SchoolReads(client, cache, domains: [.classes]) {
      try await $0.seeLanguageWeeks(body: .json(.init(classSubjectId: $1))).ok.body.json.data
    }
    places = SchoolReads(client, cache, domains: [.students]) {
      try await $0.seeLanguageStudent(
        body: .json(
          .init(
            classSubjectId: $1.subjectID, courseId: $1.courseID, personId: $1.personID))
      ).ok.body.json.data
    }
  }

  /// So many minutes a week, for everybody when nobody is listed. None stops it.
  func ask(_ minutes: Int, of students: [String], in subjectID: String, key: UUID) async
    -> MutationResult<SchoolAnswer<Bool>>
  {
    await cache.change(invalidating: [.classes]) { [client] session in
      try await client.change(session, key: key) { client, key in
        _ = try await client.setWeeklyMinutes(
          headers: .init(idempotencyKey: key),
          body: .json(
            .init(enrollmentIds: students, minutes: minutes, classSubjectId: subjectID))
        ).ok
        return true
      }
    }
  }

  /// Where they were before, to take it back with.
  func move(_ place: LanguagePlaceKey, to chapter: String?, key: UUID) async
    -> MutationResult<SchoolAnswer<String?>>
  {
    await cache.change(invalidating: [.students]) { [client] session in
      try await client.change(session, key: key) { client, key in
        try await client.moveLanguageStudent(
          headers: .init(idempotencyKey: key),
          body: .json(
            .init(
              classSubjectId: place.subjectID, courseId: place.courseID, personId: place.personID,
              chapterId: chapter))
        ).ok.body.json.data.before
      }
    }
  }
}
