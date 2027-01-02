import Foundation
import OpenAPIRuntime
import ZoonkSchoolsAPI

/// The lesson a class was given, as one student opens it.
struct GivenLesson: Hashable, Sendable {
  let assignmentID: String
  let lessonID: String
  let version: Int
}

/// Where a lesson is in its subject, by what gave it.
struct GivenWork: Hashable, Sendable {
  let lesson: GivenLesson
  let classSubjectID: String
  /// Nil for a lesson given by itself, which has no next one.
  let courseID: String?
}

/// What the school's side says beside a lesson.
struct LessonFacts: Hashable, Sendable {
  /// Whether a model may explain this student's answers.
  let isAIOn: Bool
  /// False where nobody may hear this student: what they say never leaves the device.
  let isHeard: Bool
  /// What signs it, where the place has something that does.
  let signing: SigningOffer?
}

struct SeenLesson: Hashable, Sendable {
  let lesson: PlayableLesson
  let facts: LessonFacts
}

extension ZoonkSchoolsAPI.Components.Schemas.PlayableLesson: SentLesson {}

enum HeardLine: Sendable {
  case graded(ZoonkAPI.Components.Schemas.SpokenAnswerGrade)
  /// Turned off meanwhile, past the day's limit, or nobody answered: never the student's fault.
  case unheard
}

@MainActor
struct SchoolLessonAPI {
  let client: SchoolsClient

  func work(_ assignmentID: String, _ session: AuthenticatedSession?) async throws -> GivenWork {
    let given = try await client.ask(session) {
      try await $0.seeGivenWork(body: .json(.init(assignmentId: assignmentID))).ok.body.json.data
    }
    let lesson = try given.lesson.orNotFound()

    return GivenWork(
      lesson: GivenLesson(
        assignmentID: assignmentID, lessonID: lesson.lessonId, version: lesson.version),
      classSubjectID: given.classSubjectId, courseID: given.courseId)
  }

  func lesson(_ given: GivenLesson, _ session: AuthenticatedSession?) async throws -> SeenLesson {
    let seen = try await client.ask(session) {
      try await $0.seeGivenLesson(
        body: .json(
          .init(
            assignmentId: given.assignmentID, lessonId: given.lessonID, version: given.version))
      ).ok.body.json.data
    }

    let shown = try seen.given.orNotFound()
    let lesson = shown.lesson
    let run = shown.run?.value1

    var played = PlayableLesson(
      lesson, chapter: lesson.chapter.map { ($0.id, $0.title) },
      drawing: lesson.drawing?.value1.wrappedValue, icons: lesson.icons?.additionalProperties,
      summary: lesson.summary?.value1)
    played.resume = (run?.answers ?? []).map(LessonRunAnswer.init)
    played.place = run?.place?.value1

    return SeenLesson(
      lesson: played,
      facts: LessonFacts(
        isAIOn: shown.isAiOn, isHeard: shown.isHeard,
        signing: (shown.signing?.value1).flatMap(SigningOffer.init)))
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

  /// Nil when nothing was heard in it.
  func hear(
    _ recording: VoiceRecording, stepID: String, runID: String, usedHelp: Bool?,
    _ session: AuthenticatedSession
  ) async throws -> HeardLine? {
    do {
      let grade = try await client.change(session) { client, _ in
        try await client.sendSpokenLine(
          body: .multipartForm([
            .input(
              .init(
                payload: .init(
                  body: .init(
                    attemptId: recording.attemptId, workId: runID,
                    durationMs: recording.durationMs, stepId: stepID, usedHelp: usedHelp)))),
            .file(
              .init(payload: .init(body: .init(recording.audio)), filename: "answer.m4a")),
          ])
        ).ok.body.json.data
      }
      return .graded(grade)
    } catch let refusal as SchoolRefusal {
      return refusal.reason == "unheard" ? .unheard : nil
    }
  }

  /// False when it counted already.
  func dismiss(_ takeID: String, runID: String, _ session: AuthenticatedSession) async throws
    -> Bool
  {
    try await client.change(session) {
      try await $0.dismissSpokenLine(
        headers: .init(idempotencyKey: $1), body: .json(.init(attemptId: takeID, workId: runID))
      ).ok.body.json.data.dismissed
    }
  }

  /// Nil when nobody could say.
  func why(stepID: String, runID: String, _ session: AuthenticatedSession) async throws -> String? {
    try await client.ask(session) {
      try await $0.askWhyWrong(body: .json(.init(stepId: stepID, workId: runID)))
        .ok.body.json.data.explanation
    }
  }

  func finish(
    _ completion: LessonCompletion, of work: GivenWork, _ session: AuthenticatedSession
  ) async throws -> LessonCompletionOutcome {
    let given = work.lesson

    do {
      let answer = try await client.change(session) {
        try await $0.finishLesson(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              skippedWritingStepIds: completion.skippedWritingStepIDs,
              unplayableStepIds: completion.unplayableStepIDs.isEmpty
                ? nil : completion.unplayableStepIDs,
              workId: completion.runID, lessonId: given.lessonID, version: given.version))
        ).ok.body.json.data
      }

      guard let finished = answer.finished else { return .incomplete }

      return .completed(
        await after(
          LessonCompletionSummary(
            marks: StudyMarks(
              right: finished.right, wrong: finished.wrong, waiting: finished.waiting),
            classShare: answer.goal?.value1.share),
          in: work, session))
    } catch APIError.notFound, APIError.unavailable {
      return .failed
    } catch is SchoolRefusal {
      return .failed
    }
  }

  /// What comes after: the subject's next lesson or, after the last, the certificate. The lesson is
  /// saved either way, so a failure here only goes unsaid.
  private func after(
    _ finished: LessonCompletionSummary, in work: GivenWork, _ session: AuthenticatedSession
  ) async -> LessonCompletionSummary {
    var summary = finished
    guard let course = work.courseID else { return summary }

    do {
      let next = try await client.ask(session) {
        try await $0.seeNextLesson(
          body: .json(.init(classSubjectId: work.classSubjectID, courseId: course))
        ).ok.body.json.data.lesson
      }

      if let next {
        summary.next = .init(
          lesson: UnopenedLesson(
            classSubjectID: work.classSubjectID, courseID: course, lessonID: next.id),
          title: next.title, picture: next.picture)
      } else {
        let taken = try await client.change(session) {
          try await $0.takeCertificate(
            headers: .init(idempotencyKey: $1),
            body: .json(.init(classSubjectId: work.classSubjectID, courseId: course))
          ).ok.body.json.data
        }
        summary.certificate = EarnedCertificate(
          code: taken.code, name: taken.name, title: taken.title, completedOn: taken.completedOn)
      }
    } catch {
      return summary
    }

    return summary
  }
}
