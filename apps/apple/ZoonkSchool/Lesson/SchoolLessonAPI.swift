import Foundation
import ZoonkSchoolsAPI

/// The lesson a class was given, as one student opens it.
struct GivenLesson: Hashable, Sendable {
  let assignmentID: String
  let lessonID: String
  let version: Int
}

struct SeenLesson: Hashable, Sendable {
  /// Whose answers this device keeps.
  let learnerID: String
  let lesson: PlayableLesson
}

struct SchoolLessonAPI: Sendable {
  let client: SchoolsClient

  func lesson(_ given: GivenLesson, token: String?) async throws -> SeenLesson {
    let output = try await client.perform(token: token) {
      try await $0.seeGivenLesson(
        body: .json(
          .init(
            assignmentId: given.assignmentID, lessonId: given.lessonID, version: given.version)))
    }

    switch output {
    case .ok(let response):
      let seen = try response.body.json.data
      guard let shown = seen.given else { throw APIError.notFound }
      let lesson = shown.lesson
      let run = shown.run?.value1

      return SeenLesson(
        learnerID: seen.learnerId,
        lesson: PlayableLesson(
          id: lesson.id, title: lesson.title, language: lesson.language,
          targetLanguage: lesson.targetLanguage, chapterTitle: lesson.chapter?.title,
          chapterID: lesson.chapter?.id, steps: lesson.steps, summary: lesson.summary?.value1,
          tutorSuggestions: [], resume: (run?.answers ?? []).map(LessonRunAnswer.init),
          place: run?.place?.value1, appliedFigures: lesson.appliedFigures ?? []))
    case .unauthorized: throw APIError.unauthorized
    case .notFound, .badRequest, .conflict, .code402: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }

  func start(_ given: GivenLesson, token: String) async throws -> LessonStartOutcome {
    let output = try await client.perform(token: token) {
      try await $0.startLesson(
        body: .json(
          .init(
            assignmentId: given.assignmentID, lessonId: given.lessonID, version: given.version)))
    }

    switch output {
    case .ok(let response):
      let started = try response.body.json.data
      let run = started.run

      return .success(
        LessonRunStart(
          runId: run.runId, clockId: started.clockId, startedAt: run.startedAt,
          answers: run.answers.map(LessonRunAnswer.init), place: run.place?.value1,
          hyperdrive: .none, optionalStepIds: run.optionalStepIds ?? []))
    case .unauthorized: throw APIError.unauthorized
    case .notFound, .conflict, .code402: return .failure(.notFound)
    default: return .failure(.failed)
    }
  }

  func check(_ check: LessonCheck, token: String) async throws -> LessonCheckOutcome {
    let output = try await client.perform(token: token) {
      try await $0.checkLessonAnswer(
        body: .json(
          .init(
            answer: check.answer, durationMs: min(check.durationMs, 3_600_000),
            retryRound: check.retryRound, usedHelp: check.usedHelp, attemptId: check.attemptID,
            stepId: check.stepID, workId: check.runID)))
    }

    switch output {
    case .ok(let response): return .checked(LessonStepResult(try response.body.json.data.result))
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound, .conflict, .code402: return .refused
    default: return .failed
    }
  }

  /// False when the server left it out, as for a place older than the one it has.
  func keepPlace(
    _ input: ZoonkAPI.Components.Schemas.LessonPlaceInput, of given: GivenLesson, token: String
  ) async throws -> Bool {
    let output = try await client.perform(token: token) {
      try await $0.keepLessonPlace(
        body: .json(
          .init(
            workId: input.runId, lessonId: given.lessonID, version: given.version,
            place: input.place)))
    }

    switch output {
    case .ok(let response): return try response.body.json.data.status == .updated
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound, .conflict, .code402: return false
    default: throw APIError.unavailable
    }
  }

  /// False when the server dropped this clock.
  func keepClock(_ input: ZoonkAPI.Components.Schemas.LessonClockInput, token: String)
    async throws -> Bool
  {
    let output = try await client.perform(token: token) {
      try await $0.keepLessonClock(body: .json(input))
    }

    switch output {
    case .ok(let response): return try response.body.json.data.status == .updated
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }

  func finish(_ completion: LessonCompletion, of given: GivenLesson, token: String) async throws
    -> LessonCompletionOutcome
  {
    let output = try await client.perform(token: token) {
      try await $0.finishLesson(
        body: .json(
          .init(
            workId: completion.runID, lessonId: given.lessonID, version: given.version,
            skippedWritingStepIds: completion.skippedWritingStepIDs)))
    }

    switch output {
    case .ok(let response):
      guard let finished = try response.body.json.data.finished else { return .incomplete }

      return .completed(
        LessonCompletionSummary(
          right: finished.right, wrong: finished.wrong, waiting: finished.waiting))
    case .unauthorized: throw APIError.unauthorized
    default: return .failed
    }
  }
}
