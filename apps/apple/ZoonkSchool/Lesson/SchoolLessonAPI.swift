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

@MainActor
struct SchoolLessonAPI {
  let client: SchoolsClient

  func lesson(_ given: GivenLesson, _ session: AuthenticatedSession?) async throws -> SeenLesson {
    let seen = try await client.ask(session) {
      try await $0.seeGivenLesson(
        body: .json(
          .init(
            assignmentId: given.assignmentID, lessonId: given.lessonID, version: given.version))
      ).ok.body.json.data
    }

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
  }

  func start(_ given: GivenLesson, _ session: AuthenticatedSession) async throws
    -> LessonStartOutcome
  {
    do {
      let started = try await client.change(session) {
        try await $0.startLesson(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              assignmentId: given.assignmentID, lessonId: given.lessonID, version: given.version))
        ).ok.body.json.data
      }
      let run = started.run

      return .success(
        LessonRunStart(
          runId: run.runId, clockId: started.clockId, startedAt: run.startedAt,
          answers: run.answers.map(LessonRunAnswer.init), place: run.place?.value1,
          hyperdrive: .none, optionalStepIds: run.optionalStepIds ?? []))
    } catch APIError.notFound {
      return .failure(.notFound)
    } catch is SchoolRefusal {
      return .failure(.notFound)
    } catch APIError.unavailable {
      return .failure(.failed)
    }
  }

  func check(_ check: LessonCheck, _ session: AuthenticatedSession) async throws
    -> LessonCheckOutcome
  {
    do {
      let checked = try await client.ask(session) {
        try await $0.checkLessonAnswer(
          body: .json(
            .init(
              answer: check.answer, durationMs: min(check.durationMs, 3_600_000),
              retryRound: check.retryRound, usedHelp: check.usedHelp, attemptId: check.attemptID,
              stepId: check.stepID, workId: check.runID))
        ).ok.body.json.data
      }

      return .checked(LessonStepResult(checked.result))
    } catch APIError.notFound {
      return .refused
    } catch is SchoolRefusal {
      return .refused
    } catch APIError.unavailable {
      return .failed
    }
  }

  /// False when the server left it out, as for a place older than the one it has.
  func keepPlace(
    _ input: ZoonkAPI.Components.Schemas.LessonPlaceInput, of given: GivenLesson,
    _ session: AuthenticatedSession
  ) async throws -> Bool {
    do {
      return try await client.change(session) {
        try await $0.keepLessonPlace(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              workId: input.runId, lessonId: given.lessonID, version: given.version,
              place: input.place))
        ).ok.body.json.data.status == .updated
      }
    } catch APIError.notFound {
      return false
    } catch is SchoolRefusal {
      return false
    }
  }

  /// False when the server dropped this clock.
  func keepClock(
    _ input: ZoonkAPI.Components.Schemas.LessonClockInput, _ session: AuthenticatedSession
  ) async throws -> Bool {
    try await client.change(session) {
      try await $0.keepLessonClock(headers: .init(idempotencyKey: $1), body: .json(input))
        .ok.body.json.data.status == .updated
    }
  }

  func finish(
    _ completion: LessonCompletion, of given: GivenLesson, _ session: AuthenticatedSession
  ) async throws -> LessonCompletionOutcome {
    do {
      let finished = try await client.change(session) {
        try await $0.finishLesson(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              skippedWritingStepIds: completion.skippedWritingStepIDs,
              unplayableStepIds: completion.unplayableStepIDs.isEmpty
                ? nil : completion.unplayableStepIDs,
              workId: completion.runID, lessonId: given.lessonID, version: given.version))
        ).ok.body.json.data.finished
      }

      return finished.map {
        .completed(
          LessonCompletionSummary(right: $0.right, wrong: $0.wrong, waiting: $0.waiting))
      } ?? .incomplete
    } catch APIError.notFound, APIError.unavailable {
      return .failed
    } catch is SchoolRefusal {
      return .failed
    }
  }
}
