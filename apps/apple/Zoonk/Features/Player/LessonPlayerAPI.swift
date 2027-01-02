import Foundation
import OpenAPIRuntime

struct LessonFit: Hashable, Sendable {
  struct Course: Hashable, Sendable {
    let id: String
    let title: String
    /// Where "Build my plan" starts the course: this lesson's chapter, or nil for its beginning.
    let startChapterId: String?
  }

  let chapterTitle: String
  let lessonNumber: Int
  let lessonCount: Int
  let course: Course?
}

/// Only asked on the learner's tap.
enum LessonWritingOutcome: Hashable, Sendable {
  case ready
  case writing(run: String?)
  /// Every draft was held back by its checks; plans moved on without it.
  case setAside
  case refused(LessonRunRefusal)
  case failed
}

extension Components.Schemas.PlayableLibraryLessonResponseReady.LessonPayload: SentLesson {}

struct LessonPlayerAPI: Sendable {
  private let clients: APIClientFactory

  init(clients: APIClientFactory) {
    self.clients = clients
  }

  func uploadSketch(
    file: URL, pathname: String, token: String, sketch: Components.Schemas.SketchUpload
  ) async throws {
    try await OnboardingAPI(clients: clients).upload(
      file: file, pathname: pathname, token: token, sketch: sketch)
  }

  func getLesson(id: String, token: String?) async throws -> LessonLoad {
    let output = try await clients.perform(token: token) {
      try await $0.getLibraryLesson(path: .init(lessonId: id))
    }

    switch output {
    case .ok(let response):
      switch try response.body.json {
      case .PlayableLibraryLessonResponseUnknown: throw APIError.updateNeeded
      case .PlayableLibraryLessonResponseReady(let ready):
        let sent = ready.lesson
        var lesson = PlayableLesson(
          sent, chapter: sent.chapter.map { ($0.id, $0.title) },
          drawing: sent.drawing?.value1.wrappedValue, icons: sent.icons?.additionalProperties,
          summary: sent.summary?.value1)
        lesson.openers = ready.openers ?? []
        lesson.readOn = LessonTodayChoices.standard.today()
        lesson.tutorSuggestions = ready.tutorSuggestions
        lesson.guestRuns = Dictionary(
          (ready.guestRuns ?? []).map { ($0.runId, $0.guestId) },
          uniquingKeysWith: { first, _ in first })
        lesson.guestIds = ready.guestIds ?? []
        lesson.resume = (ready.resume ?? []).map(LessonRunAnswer.init)
        lesson.place = ready.place?.value1
        lesson.saved = ready.saved
        lesson.scripts = ReadingScripts(
          language: sent.targetLanguage, current: sent.readingScript?.value1,
          choices: sent.scriptChoices)
        lesson.tutorAsksWhy = ready.goalConnection != nil
        lesson.pendingChangeId = sent.pendingChangeId
        lesson.deferredPractice = sent.deferredPractice.map {
          .init(runId: $0.runId, stepId: $0.stepId)
        }
        return .ready(lesson)
      case .PlayableLibraryLessonResponseNotGenerated(let outline):
        let lesson = outline.lesson
        return .notGenerated(
          LessonOutline(id: lesson.id, title: lesson.title, description: lesson.description))
      case .PlayableLibraryLessonResponseSessionRequired(let outline):
        let lesson = outline.lesson
        return .sessionRequired(
          LessonOutline(id: lesson.id, title: lesson.title, description: lesson.description))
      }
    case .notFound, .badRequest:
      throw APIError.notFound
    case .internalServerError, .undocumented:
      throw APIError.network
    }
  }

  /// Resumes the open run (within half an hour) with its answers.
  /// `goalID`: the goal whose wait the lesson was tried from, so it counts for that goal.
  func startLesson(
    id: String, studySessionId: String?, runId: String? = nil, goalID: String? = nil,
    token: String
  ) async throws -> LessonStartOutcome {
    let body = Components.Schemas.LibraryLessonStartInput(
      goalId: goalID, runId: runId, studySessionId: studySessionId,
      timeZone: TimeZone.current.identifier)

    let output = try await clients.perform(token: token) {
      try await $0.createLibraryLessonStart(path: .init(lessonId: id), body: .json(body))
    }

    switch output {
    case .created(let response):
      guard let run = try? response.body.json else {
        return .failure(.failed)
      }

      return .success(
        LessonRunStart(
          runId: run.runId, sessionId: run.sessionId, clockId: run.clockId,
          startedAt: run.startedAt,
          answers: run.answers.map(LessonRunAnswer.init), place: run.place?.value1,
          hyperdrive: LessonHyperdriveStart(
            knownStepIds: Set(run.hyperdrive.knownStepIds), streak: run.hyperdrive.streak),
          optionalStepIds: run.optionalStepIds ?? [], saved: run.saved))
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      return .failure(.notFound)
    case .code402(let response):
      return .failure(Self.refusal(try? response.body.json, status: 402))
    case .forbidden(let response):
      return .failure(Self.refusal(try? response.body.json, status: 403))
    case .tooManyRequests(let response):
      return .failure(Self.refusal(try? response.body.json, status: 429))
    case .conflict(let response):
      guard (try? response.body.json.error.code) == "SETUP_REQUIRED" else {
        return .failure(.failed)
      }
      return .setupRequired
    case .badRequest, .internalServerError, .undocumented:
      return .failure(.failed)
    }
  }

  func updatePlace(id: String, input: Components.Schemas.LessonPlaceInput, token: String)
    async throws -> Bool
  {
    let output = try await clients.perform(token: token) {
      try await $0.updateLibraryLessonPlace(path: .init(lessonId: id), body: .json(input))
    }

    switch output {
    case .ok(let response): return try response.body.json.status != .ignored
    case .unauthorized: throw APIError.unauthorized
    case .badRequest, .notFound: return false
    case .internalServerError, .undocumented: throw APIError.network
    }
  }

  func updateClock(id: String, input: Components.Schemas.LessonClockInput, token: String)
    async throws -> Components.Schemas.LessonClockResult
  {
    let output = try await clients.perform(token: token) {
      try await $0.updateLibraryLessonClock(path: .init(lessonId: id), body: .json(input))
    }

    switch output {
    case .ok(let response): return try response.body.json
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.network
    }
  }

  func checkStep(
    stepId: String,
    answer: LessonAnswer,
    answeredAt: Date? = nil,
    attemptId: String,
    durationMs: Int,
    runId: String,
    usedHelp: Bool,
    retryRound: Int? = nil,
    practiceAction: Components.Schemas.LessonStepCheckInput.PracticeActionPayload? = nil,
    recording: Data? = nil,
    token: String
  ) async throws -> LessonCheckOutcome {
    let body = Components.Schemas.LessonStepCheckInput(
      answer: answer, answeredAt: answeredAt, attemptId: attemptId,
      durationMs: AnswerTime.sent(durationMs),
      practiceAction: practiceAction, recording: recording?.base64EncodedString(),
      retryRound: retryRound, runId: runId,
      timeZone: TimeZone.current.identifier, usedHelp: usedHelp)

    let output = try await clients.perform(
      token: token,
      operation: {
        try await $0.createStepCheck(
          path: .init(stepId: stepId), body: .json(body))
      })

    switch output {
    case .ok(let response):
      guard let result = try? response.body.json else {
        return .failed
      }

      var checked = LessonStepResult(result)
      checked.practiceStatus = result.practiceStatus?.rawValue
      return .checked(checked)
    case .conflict, .unprocessableContent, .badRequest, .notFound:
      return .refused
    case .unauthorized:
      throw APIError.unauthorized
    case .internalServerError, .serviceUnavailable, .undocumented:
      return .failed
    }
  }

  func completeLesson(
    id: String, runId: String, skippedWritingStepIds: [String], unplayableStepIds: [String] = [],
    token: String
  ) async throws -> LessonCompletionOutcome {
    let body = Components.Schemas.LibraryLessonCompletionInput(
      runId: runId,
      skippedWritingStepIds: skippedWritingStepIds.isEmpty ? nil : skippedWritingStepIds,
      timeZone: TimeZone.current.identifier,
      unplayableStepIds: unplayableStepIds.isEmpty ? nil : unplayableStepIds)

    let output = try await clients.perform(
      token: token,
      operation: {
        try await $0.createLibraryLessonCompletion(
          path: .init(lessonId: id), body: .json(body))
      })

    switch output {
    case .ok(let response):
      guard let completion = try? response.body.json else {
        return .failed
      }

      let block = completion.studyBlock.flatMap {
        try? PracticeJSON.recode($0, as: BlockMoment.self)
      }

      var day = block?.day ?? DayResult(completion)
      day?.onboardingMissions = completion.onboardingMissions.flatMap {
        OnboardingMissions($0.value1)
      }

      return .completed(
        LessonCompletionSummary(
          brainPower: block?.brainPower ?? completion.brainPower,
          isFirstCompletion: completion.isFirstCompletion,
          day: day, block: block,
          finishedChapter: completion.finishedChapter?.value1,
          planReveal: completion.planReveal.map {
            PlanRevealLead(
              goalID: $0.goalId, goalTitle: $0.goalTitle, questionsLater: $0.questionsLater,
              planQuestions: $0.planQuestions, testMinutes: $0.testMinutes,
              planReady: $0.planReady)
          },
          placementOffer: completion.placementOffer.flatMap {
            switch $0 {
            case .LibraryLessonCompletionPlacementOfferQuick(let offer):
              LevelCheckOffer(goalId: offer.goalId, kind: .quick)
            case .LibraryLessonCompletionPlacementOfferLevelTestOut(let offer)
            where offer.level != .unrecognized:
              LevelCheckOffer(
                goalId: offer.goalId, kind: .levelTestOut, level: offer.level.rawValue)
            case .LibraryLessonCompletionPlacementOfferLevelTestOut,
              .LibraryLessonCompletionPlacementOfferUnknown:
              nil
            }
          },
          // A set's lesson tells its block's story, which brings the week and the reminder ask.
          story: completion.story.flatMap { CompletionStory($0) } ?? block?.story))
    case .unprocessableContent:
      return .incomplete
    case .unauthorized:
      throw APIError.unauthorized
    case .badRequest, .notFound, .internalServerError, .undocumented:
      return .failed
    }
  }

  /// "Not now" on the lesson end's offer to check the level: the same offer waits until something
  /// new happens. False when it didn't save.
  func dismissPlacementOffer(id: String, runId: String, token: String) async throws -> Bool {
    let body = Components.Schemas.LibraryLessonCompletionInput(
      dismissPlacementOffer: true, runId: runId, timeZone: TimeZone.current.identifier)

    let output = try await clients.perform(token: token) {
      try await $0.createLibraryLessonCompletion(path: .init(lessonId: id), body: .json(body))
    }

    switch output {
    case .ok:
      return true
    case .unauthorized:
      throw APIError.unauthorized
    default:
      return false
    }
  }

  func getReadiness(id: String, token: String) async throws -> Components.Schemas.LessonReadiness {
    let output = try await clients.perform(token: token) {
      try await $0.getLibraryLessonReadiness(
        path: .init(lessonId: id))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound, .badRequest:
      throw APIError.notFound
    case .internalServerError, .serviceUnavailable, .undocumented:
      throw APIError.network
    }
  }

  /// Returns the first readiness that names no run writing the lesson: only readiness decides, so a
  /// stream that ends or fails asks it again.
  func followWriting(
    id: String, run: String?, token: String, tick: Duration = .seconds(5),
    progress: @escaping @MainActor @Sendable (_ run: String, _ event: GenerationEvent) -> Void = {
      _, _ in
    }
  ) async throws -> Components.Schemas.LessonReadiness {
    var followed = run

    while true {
      if let followed {
        do {
          for try await event in clients.generationEvents(id: followed, token: token) {
            await progress(followed, event)

            if event.step == "lessonReady" {
              break
            }
          }
        } catch {}
      }

      try Task.checkCancellation()
      let readiness = try await answeredReadiness(id: id, token: token, tick: tick)

      guard readiness.status == .generating else {
        return readiness
      }

      if readiness.generationId == nil || readiness.generationId == followed {
        try await Task.sleep(for: tick)
      }

      followed = readiness.generationId
    }
  }

  private func answeredReadiness(id: String, token: String, tick: Duration) async throws
    -> Components.Schemas.LessonReadiness
  {
    while true {
      do {
        return try await getReadiness(id: id, token: token)
      } catch APIError.network {
        try await Task.sleep(for: tick)
      }
    }
  }

  /// Writes the lesson now. Only on the learner's tap: it runs AI.
  func writeLesson(id: String, token: String) async throws -> LessonWritingOutcome {
    let output = try await clients.perform(
      token: token,
      operation: {
        try await $0.createLibraryLessonGeneration(
          path: .init(lessonId: id))
      })

    switch output {
    case .ok(let response):
      return Self.outcome(try? response.body.json)
    case .accepted(let response):
      return Self.outcome(try? response.body.json)
    case .conflict:
      return .setAside
    case .code402(let response):
      return .refused(Self.refusal(try? response.body.json, status: 402))
    case .forbidden(let response):
      return .refused(Self.refusal(try? response.body.json, status: 403))
    case .tooManyRequests(let response):
      return .refused(Self.refusal(try? response.body.json, status: 429))
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      return .refused(.notFound)
    case .badRequest, .internalServerError, .undocumented:
      return .failed
    }
  }

  func hint(stepId: String, request: CodeHintRequest, token: String) async throws -> CodeHintOutcome
  {
    let output = try await clients.perform(token: token) {
      try await $0.createStepHint(path: .init(stepId: stepId), body: .json(request.body))
    }
    switch output {
    case .ok(let response):
      return (try? response.body.json).map(CodeHintOutcome.hinted) ?? .failed
    case .code402(let response):
      return .refused(Self.refusal(try? response.body.json, status: 402))
    case .forbidden(let response):
      return .refused(Self.refusal(try? response.body.json, status: 403))
    case .tooManyRequests(let response):
      return .refused(Self.refusal(try? response.body.json, status: 429))
    case .conflict:
      return .alreadyAsked
    case .unauthorized:
      throw APIError.unauthorized
    case .badRequest, .notFound, .unprocessableContent, .serviceUnavailable, .internalServerError,
      .undocumented:
      return .failed
    }
  }

  /// "Explain my answer" on a wrong typed answer. Only on the learner's tap: it may run AI.
  func explainAnswer(stepId: String, answer: String, token: String) async throws
    -> AnswerExplanationOutcome
  {
    let output = try await clients.perform(
      token: token,
      operation: {
        try await $0.createStepAnswerExplanation(
          path: .init(stepId: stepId), body: .json(.init(answer: answer)))
      })

    switch output {
    case .ok(let response):
      return (try? response.body.json.explanation).map { .explained($0) } ?? .failed
    case .code402(let response):
      return .refused(Self.refusal(try? response.body.json, status: 402))
    case .forbidden(let response):
      return .refused(Self.refusal(try? response.body.json, status: 403))
    case .tooManyRequests(let response):
      return .refused(Self.refusal(try? response.body.json, status: 429))
    case .unauthorized:
      throw APIError.unauthorized
    case .badRequest, .notFound, .unprocessableContent, .internalServerError, .undocumented:
      return .failed
    }
  }

  /// Nil outside a public chapter.
  func getLessonFit(id: String, token: String?) async -> LessonFit? {
    let output = try? await clients.perform(token: token) {
      try await $0.getLibraryLessonFit(path: .init(lessonId: id))
    }

    guard case .ok(let response) = output, let fit = try? response.body.json else {
      return nil
    }

    return LessonFit(
      chapterTitle: fit.chapter.title, lessonNumber: fit.chapter.lessonNumber,
      lessonCount: fit.chapter.lessonCount,
      course: fit.course.map {
        LessonFit.Course(
          id: $0.id, title: $0.title, startChapterId: $0.startChapterId)
      })
  }

  /// Writes the lesson's personal example lines (every screen's, in one call). Only after the
  /// learner's first action in a lesson: it may run AI.
  func requestExampleLines(stepId: String, token: String) async throws {
    _ = try await clients.perform(token: token) {
      try await $0.requestCurrentUserStepExampleLine(path: .init(stepId: stepId))
    }
  }

  /// Reading never writes one.
  func getExampleLine(stepId: String, token: String) async -> String? {
    let output = try? await clients.perform(token: token) {
      try await $0.getCurrentUserStepExampleLine(path: .init(stepId: stepId))
    }

    guard case .ok(let response) = output, let line = try? response.body.json.line else {
      return nil
    }

    return line
  }

  private static func outcome(_ generation: Components.Schemas.LessonGeneration?)
    -> LessonWritingOutcome
  {
    generation?.status == .ready ? .ready : .writing(run: generation?.generationId)
  }

  /// Reads a refused allowance or AI claim: `USAGE_LIMIT_REACHED` with `details.limit`,
  /// `SLOW_DOWN` with `details.retryAfterSeconds`, or a guest's `SIGN_UP_REQUIRED`.
  static func refusal(_ error: Components.Schemas._Error?, status: Int) -> LessonRunRefusal {
    let code = error?.error.code
    let details = error?.error.details?.value as? [String: (any Sendable)?]

    switch code {
    case "SLOW_DOWN":
      let seconds = (details?["retryAfterSeconds"] ?? nil) as? Int ?? 30
      return .slowDown(until: .now.addingTimeInterval(TimeInterval(seconds)))
    case "SIGN_UP_REQUIRED":
      return .limitReached(tier: .guest, period: .day)
    default:
      let limit = (details?["limit"] ?? nil) as? [String: (any Sendable)?]
      let tierName = (limit?["tier"] ?? nil) as? String
      let periodName = (limit?["period"] ?? nil) as? String
      let tier: LearnerTier =
        switch tierName ?? (status == 403 ? "guest" : status == 402 ? "free" : "plus") {
        case "guest": .guest
        case "free": .free
        default: .plus
        }
      let period: LessonRunRefusal.Period =
        switch periodName {
        case "total": .total
        case "rolling30Days":
          .last30Days(
            availableAt: Date(
              opening: (limit?["availableAt"] ?? details?["availableAt"] ?? nil) as? String,
              receivedAt: .now),
            total: (limit?["limit"] ?? nil) as? Int)
        default: .day
        }
      return .limitReached(tier: tier, period: period)
    }
  }
}
