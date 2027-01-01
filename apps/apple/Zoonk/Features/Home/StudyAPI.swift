import Foundation

/// A run's steps as they're reported, with the run that reported them.
typealias RunProgress = @MainActor @Sendable (_ run: String, _ event: GenerationEvent) -> Void

/// Every write here starts only from a tap.
protocol StudyAPIClient: Sendable {
  func getStages(token: String, goalID: String) async throws -> Components.Schemas.GoalStages
  func getStage(token: String, goalID: String, id: Int) async throws -> PickedStage?
  func getLearn(token: String, timeZone: String) async throws -> LearnContent
  func learnChanged(token: String, goalID: String, since: Date) async throws -> Bool
  /// `afterWriting` once the run the last start named has ended, so it starts with what there is.
  func startStop(token: String, request: StopPlace, afterWriting: Bool) async throws -> StopStart
  func deferMock(token: String, request: StopPlace, day: Int?) async throws -> GoalNext
  /// With `topic`, everything left on the stop's topic leaves the plan, as known.
  func skipStop(token: String, request: StopPlace, topic: Bool) async throws -> StopSkip
  /// Only on the learner's tap, since it outlines the goal's next lessons with AI.
  func prepareNext(token: String, goalID: String) async throws -> GoalNext
  /// Ends once the run writing a stop's questions or prompt has, whether or not it wrote them all.
  func followStopRun(token: String, run: String, progress: @escaping RunProgress) async throws
  func getBlockStory(token: String, block: StudyBlockPlace) async throws -> CompletionStory?
  func lessonReadiness(token: String, lessonID: String) async throws
    -> Components.Schemas.LessonReadiness
  /// Only on the learner's tap: opening a written question admits its grading, or writes it.
  func startWriting(token: String, blockID: String) async throws -> WritingStart
  /// How the lesson stands once no run writes it; `run` is the one the learner's tap started.
  func followWriting(
    token: String, lessonID: String, run: String?, progress: @escaping RunProgress
  ) async throws -> Components.Schemas.LessonReadiness
  /// Only on the learner's tap: research reads their uploads instead of searching again.
  func answerUploadRequest(token: String, goalID: String, sourceIDs: [String]) async throws
    -> UploadAnswer
  func dismissUploadRequest(token: String, goalID: String) async throws
  func markMilestoneShown(token: String, milestoneID: String) async throws
  func getWeeklyRecap(token: String, goalID: String, day: String) async throws -> WeeklyRecap
  func getLanguageToday(token: String, goalID: String) async throws -> LanguageTodayView
}

struct StudyAPI: StudyAPIClient {
  let clients: APIClientFactory
  /// Material that answers a goal's ask is a Study tools step, which can finish the mission.
  var moments: MissionMomentInbox?

  // copied-on-purpose: The generated stage and practice responses have distinct enums.
  func getStages(token: String, goalID: String) async throws -> Components.Schemas.GoalStages {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalStages(path: .init(goalId: goalID)) {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func getStage(token: String, goalID: String, id: Int) async throws -> PickedStage? {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalStage(
        path: .init(goalId: goalID, stageId: id),
        query: .init(timeZone: TimeZone.current.identifier))
      {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: return nil
      default: throw APIError.unavailable
      }
    }
  }

  func getLearn(token: String, timeZone: String) async throws -> LearnContent {
    try await clients.perform(token: token) { client in
      switch try await client.getLearn(query: .init(timeZone: timeZone)) {
      case .ok(let response):
        return .goal(try PracticeJSON.recode(try response.body.json))
      case .notFound(let response):
        let problem: LearnProblem = try PracticeJSON.recode(try response.body.json)

        guard problem.error.code == "NO_ACTIVE_GOAL" else {
          throw APIError.notFound
        }

        return .noGoal
      case .conflict(let response):
        let problem: LearnProblem = try PracticeJSON.recode(try response.body.json)

        if problem.error.code == "PLAN_NOT_READY", let goal = problem.error.details?.goal {
          return .preparing(goalID: goal.id, displayName: goal.displayName)
        }

        return .goalNotActive
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func learnChanged(token: String, goalID: String, since: Date) async throws -> Bool {
    try await clients.planChanged(token: token, goalId: goalID, since: since, watch: .today)
  }

  func startStop(token: String, request: StopPlace, afterWriting: Bool) async throws -> StopStart {
    if let start = try await sendStart(token: token, request: request, afterWriting: afterWriting) {
      return start
    }

    // A run that wrote too little leaves nothing to start with, so the same press asks for another,
    // as on main.
    guard let start = try await sendStart(token: token, request: request, afterWriting: false)
    else {
      throw APIError.unavailable
    }

    return start
  }

  /// Nil when a start after the run finds too few questions to start with.
  private func sendStart(token: String, request: StopPlace, afterWriting: Bool) async throws
    -> StopStart?
  {
    try await clients.perform(token: token) { client in
      switch try await client.startGoalStop(
        path: .init(goalId: request.goalID),
        body: .json(
          .init(
            afterWriting: afterWriting ? true : nil, stopKey: request.stopKey,
            timeZone: TimeZone.current.identifier)))
      {
      case .ok(let response):
        switch try response.body.json {
        case .GoalStopStarted(let started):
          return .started(started.opening, next: try GoalNext(started.next))
        case .GoalStopChanged(let changed):
          return .changed(try GoalNext(changed.next))
        // Only a request with `view=opening` gets `opened`.
        case .GoalStopOpened, .GoalStopStartUnknown:
          throw APIError.unavailable
        }
      case .accepted(let response):
        let writing = try response.body.json

        guard let content = StopWriting.Content(rawValue: writing.kind.rawValue) else {
          throw APIError.unavailable
        }

        return .waiting(.writing(content, run: writing.generationId))
      case .code402(let response):
        let error = try response.body.json
        return error.error.code == "PLUS_REQUIRED"
          ? .plusRequired : .waiting(.refused(LessonPlayerAPI.refusal(error, status: 402)))
      case .forbidden(let response):
        return .waiting(
          .refused(LessonPlayerAPI.refusal(try response.body.json, status: 403)))
      case .tooManyRequests(let response):
        return .waiting(
          .refused(LessonPlayerAPI.refusal(try response.body.json, status: 429)))
      case .conflict(let response):
        switch try response.body.json.error.code {
        case "EXAM_CHOICE_REQUIRED": return .needsChoice
        case "LESSON_SET_ASIDE": return .waiting(.setAside)
        case "QUESTIONS_NEEDED" where afterWriting: return nil
        default: throw APIError.unavailable
        }
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func deferMock(token: String, request: StopPlace, day: Int?) async throws -> GoalNext {
    try await clients.perform(token: token) { client in
      switch try await client.deferGoalMock(
        path: .init(goalId: request.goalID),
        body: .json(
          .init(day: day, stopKey: request.stopKey, timeZone: TimeZone.current.identifier)))
      {
      case .ok(let response):
        return try GoalNext(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func skipStop(token: String, request: StopPlace, topic: Bool) async throws -> StopSkip {
    try await clients.perform(token: token) { client in
      switch try await client.skipGoalStop(
        path: .init(goalId: request.goalID),
        body: .json(
          .init(
            scope: topic ? .topic : nil,
            stopKey: request.stopKey,
            timeZone: TimeZone.current.identifier)))
      {
      case .ok(let response):
        switch try response.body.json {
        case .GoalStopSkipped(let skipped):
          return StopSkip(
            next: try GoalNext(skipped.next), skipped: true,
            story: skipped.story.flatMap { CompletionStory($0) })
        case .GoalStopChanged(let changed):
          return StopSkip(next: try GoalNext(changed.next), skipped: false, story: nil)
        case .GoalStopSkipUnknown:
          throw APIError.unavailable
        }
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func prepareNext(token: String, goalID: String) async throws -> GoalNext {
    try await clients.perform(token: token) { client in
      switch try await client.prepareGoalNext(
        path: .init(goalId: goalID),
        body: .json(.init(timeZone: TimeZone.current.identifier)))
      {
      case .ok(let response):
        return try GoalNext(try response.body.json)
      case .accepted:
        return .preparing(writing: true)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func followStopRun(token: String, run: String, progress: @escaping RunProgress) async throws {
    for try await event in clients.generationEvents(id: run, token: token) {
      await progress(run, event)
    }
  }

  func getBlockStory(token: String, block: StudyBlockPlace) async throws -> CompletionStory? {
    try await clients.perform(token: token) { client in
      switch try await client.getStudyBlockStory(
        path: .init(sessionId: block.sessionID, blockId: block.blockID),
        query: .init(timeZone: TimeZone.current.identifier))
      {
      case .ok(let response):
        return try PracticeJSON.recode(try response.body.json)
      case .notFound:
        return nil
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func lessonReadiness(token: String, lessonID: String) async throws
    -> Components.Schemas.LessonReadiness
  {
    try await LessonPlayerAPI(clients: clients).getReadiness(id: lessonID, token: token)
  }

  func startWriting(token: String, blockID: String) async throws -> WritingStart {
    try await ExamAPI(clients: clients).startWriting(token: token, blockId: blockID)
  }

  func followWriting(
    token: String, lessonID: String, run: String?, progress: @escaping RunProgress
  ) async throws -> Components.Schemas.LessonReadiness {
    try await LessonPlayerAPI(clients: clients).followWriting(
      id: lessonID, run: run, token: token, progress: progress)
  }

  func getLanguageToday(token: String, goalID: String) async throws -> LanguageTodayView {
    try await clients.perform(token: token) { client in
      switch try await client.getLanguageToday(path: .init(goalId: goalID)) {
      case .ok(let response):
        return try PracticeJSON.recode(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func answerUploadRequest(token: String, goalID: String, sourceIDs: [String]) async throws
    -> UploadAnswer
  {
    try await clients.perform(token: token) { client in
      switch try await client.createResearch(
        body: .json(.init(goalId: goalID, sourceIds: sourceIDs)))
      {
      case .accepted(let response):
        let missions = try response.body.json.onboardingMissions
        await moments?.hear(missions.flatMap { OnboardingMissions($0.value1) })
        return .answered
      case .conflict(let response):
        guard try response.body.json.error.code == "UPLOAD_ALREADY_READ" else {
          throw APIError.unavailable
        }

        return .alreadyRead
      case .unprocessableContent(let response):
        guard try response.body.json.error.code == "UPLOAD_UNREADABLE" else {
          throw APIError.unavailable
        }

        return .unreadable
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func dismissUploadRequest(token: String, goalID: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.dismissGoalUploadRequest(path: .init(goalId: goalID)) {
      case .noContent:
        return
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      default:
        throw APIError.unavailable
      }
    }
  }

  func markMilestoneShown(token: String, milestoneID: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.createMilestoneView(path: .init(milestoneId: milestoneID)) {
      case .ok:
        return
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func getWeeklyRecap(token: String, goalID: String, day: String) async throws -> WeeklyRecap {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserWeeklyRecap(
        query: .init(goalId: goalID, timeZone: TimeZone.current.identifier, weekStart: day))
      {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }
}
