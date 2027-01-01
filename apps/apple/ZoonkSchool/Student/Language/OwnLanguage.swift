import Foundation
import ZoonkSchoolsAPI

typealias MyLanguage = SchoolSchemas.SeeMyLanguageOutput
typealias LanguageWord = SchoolSchemas.ReviewLanguageWordsOutput.QuestionPayload
typealias LanguageStart = SchoolSchemas.CheckLanguageStartOutput.QuestionPayload

/// A language a student learns at their own pace, as one course in one of their subjects.
struct OwnLanguage: Hashable, Sendable {
  let classSubjectID: String
  let courseID: String
  /// What their school calls it.
  let name: String
}

/// What they said the word means. Nil only asks for the next one.
struct WordAnswer: Hashable {
  let word: LanguageWord
  let meaning: String
}

extension StudentStore {
  /// Answers how the last one went and the next word to come back to.
  func reviewWords(
    _ language: OwnLanguage, _ answer: WordAnswer?, opensLesson: Bool, key: UUID
  ) async -> MutationResult<SchoolAnswer<SchoolSchemas.ReviewLanguageWordsOutput>> {
    await cache.change(invalidating: answer == nil ? [] : .ownWork) { [client] session in
      try await client.change(session, key: key) {
        try await $0.reviewLanguageWords(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              answer: answer.map {
                .init(id: $0.word.id, meaning: $0.meaning, workId: $0.word.workId)
              },
              classSubjectId: language.classSubjectID, courseId: language.courseID,
              opener: opensLesson))
        ).ok.body.json.data
      }
    }
  }

  /// A short check of where they start, one question at a time. No question is its end.
  func checkStart(
    _ language: OwnLanguage, _ answer: SchoolSchemas.LanguageLevelTestAnswerInput?, key: UUID
  ) async -> MutationResult<SchoolAnswer<LanguageStart?>> {
    await cache.change(invalidating: answer == nil ? [] : .ownWork) { [client] session in
      try await client.change(session, key: key) {
        try await $0.checkLanguageStart(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              classSubjectId: language.classSubjectID, courseId: language.courseID,
              answer: answer.map { .init(value1: $0) }))
        ).ok.body.json.data.question
      }
    }
  }
}
