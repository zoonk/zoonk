import Foundation
import OpenAPIRuntime

/// Transport, sign-in and missing resources stay `APIError`.
enum PracticeAPIError: Error, Equatable, Sendable {
  case conflict(code: String?)
  case needsExamChoice([String])
  case invalid(code: String?)
  case limit(HelpLimit)
  case plusRequired
  case preparing

  /// Main's `requestQuestionWriting`: Plus required only when the refusal says `PLUS_REQUIRED`;
  /// every other 402, 403 or 429 is the learner's help limit.
  init(writingRefused refusal: VoiceRefusal) {
    self = refusal.limit.map(Self.limit) ?? .plusRequired
  }

  var helpLimit: HelpLimit? {
    if case .limit(let limit) = self { limit } else { nil }
  }
}

enum PracticeGenerationStart: Equatable {
  case generating(generationId: String?)
  case nothingToSkip
  case ready
}

enum StudyAnswerOutcome: Equatable {
  case alreadyAnswered
  case answered(PracticeFeedback)
  case blockNotActive
}

struct TestOutTest: Equatable {
  var chapterTitle: String
  var needsItems: [String]
  var passMark: Double
  var questions: [PracticeQuestion]
  var trueFalseLabels: PracticeTrueFalseLabels
}

enum TestOutLoad: Equatable {
  case nothingToSkip
  case test(TestOutTest)
}

struct MistakeLessonReplay: Equatable, Decodable {
  let lessonId: String
  let language: String
  let targetLanguage: String?
  let step: LessonStep
}

/// The original question first.
struct MistakePracticeEntry: Equatable, Identifiable {
  var cause: Components.Schemas.MistakeCause?
  var drill: PracticeDrill
  var mistakeId: String
  var questions: [PracticeQuestion]
  /// The order this entry laid out its options in, sent back with an answer to its question.
  var showing: String
  var lesson: MistakeLessonReplay? = nil
  var tutorAvailable = true
  var missedQuestion = ""

  var id: String { mistakeId }
}

struct MistakePracticeSet: Equatable {
  var entries: [MistakePracticeEntry]
  var trueFalseLabels: PracticeTrueFalseLabels
  /// The mistakes of entries left out because this build can't play their lesson screen. They stay
  /// open for the web or an updated app, and a day block's finish names them so the block can end.
  var unplayableMistakeIds: [String] = []

  func leavingOut(_ isUnplayable: (LessonStep) -> Bool) -> MistakePracticeSet {
    var set = self
    set.entries = []

    for entry in entries {
      if let lesson = entry.lesson, isUnplayable(lesson.step) {
        set.unplayableMistakeIds.append(entry.mistakeId)
      } else {
        set.entries.append(entry)
      }
    }

    return set
  }
}

struct MistakePracticeGrade: Equatable {
  var answerId: String?
  var correctAnswer: PracticeAnswer?
  var explanation: String?
  var fixed: Bool
  var fixedMistakeIds: [String]
  var isCorrect: Bool
  var reached: PracticeReached
  var trap: String?
  /// Right on the day of the miss: it counts, and fixes the entry only on a later day.
  var requiresLaterDay = false
  var lessonResult: LessonStepResult? = nil
  var notSure = false
  var workedSteps: [String] = []
}

struct NoticedPattern: Equatable, Sendable {
  let id: String
  let isTypos: Bool
  let title: String
}

struct CheckpointLoad: Equatable {
  var checkpoint: Components.Schemas.Checkpoint
  var questions: [PracticeQuestion]
  var trueFalseLabels: PracticeTrueFalseLabels
}

/// Generated payloads that inline the same schema several times are read once through
/// `PracticeJSON`.
struct PracticeAPI: Sendable {
  private let clients: APIClientFactory

  init(clients: APIClientFactory) {
    self.clients = clients
  }

  private var timeZone: String { TimeZone.current.identifier }

  func studyBlock(token: String, sessionId: String, blockId: String) async throws
    -> QuestionBlockDetail
  {
    try await perform(token) { client in
      switch try await client.getStudyBlock(path: .init(sessionId: sessionId, blockId: blockId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func startStudyBlock(token: String, sessionId: String, blockId: String) async throws {
    try await perform(token) { client in
      switch try await client.createStudyBlockStart(
        path: .init(sessionId: sessionId, blockId: blockId), body: .json(.init(timeZone: timeZone)))
      {
      case .ok: return
      case .accepted: throw PracticeAPIError.preparing
      case .unauthorized: throw APIError.unauthorized
      case .conflict(let response):
        throw PracticeAPIError.conflict(code: try? response.body.json.error.code)
      default: throw APIError.unavailable
      }
    }
  }

  func answerStudy(
    token: String, sessionId: String, blockId: String, itemId: String, answer: PracticeAnswer,
    durationMs: Int
  ) async throws -> StudyAnswerOutcome {
    let body = Components.Schemas.StudyAnswerInput(
      answer: try PracticeJSON.recode(answer), durationMs: min(durationMs, 3_600_000),
      itemId: itemId,
      timeZone: timeZone)

    return try await perform(token) { client in
      switch try await client.createStudyAnswer(
        path: .init(sessionId: sessionId, blockId: blockId), body: .json(body))
      {
      case .ok(let response): return .answered(try PracticeJSON.recode(try response.body.json))
      case .unauthorized: throw APIError.unauthorized
      case .conflict(let response):
        return (try? response.body.json.error.code) == "ALREADY_ANSWERED"
          ? .alreadyAnswered : .blockNotActive
      default: throw APIError.unavailable
      }
    }
  }

  /// A block's say-it answered on its listening screen, in place of saying it out loud.
  func answerSayIt(
    token: String, sessionId: String, blockId: String, stepId: String, answer: LessonAnswer,
    attemptId: String, durationMs: Int, reason: SayItListeningReason
  ) async throws -> SayItListenOutcome {
    let request = SayItListeningRequest(
      answer: answer, attemptId: attemptId, durationMs: min(durationMs, 3_600_000),
      reason: reason, stepId: stepId, timeZone: timeZone)
    let body: Components.Schemas.SayItListeningInput = try PracticeJSON.recode(request)

    return try await perform(token) { client in
      switch try await client.createStudySayItAnswer(
        path: .init(sessionId: sessionId, blockId: blockId), body: .json(body))
      {
      case .ok(let response): return .answered(LessonStepResult(try response.body.json))
      case .unauthorized: throw APIError.unauthorized
      case .conflict(let response):
        return (try? response.body.json.error.code) == "ALREADY_ANSWERED"
          ? .alreadyAnswered : .blockNotActive
      default: throw APIError.unavailable
      }
    }
  }

  func finishStudyBlock(token: String, sessionId: String, blockId: String) async throws
    -> Components.Schemas.StudyBlockCompletion
  {
    try await perform(token) { client in
      switch try await client.createStudyBlockCompletion(
        path: .init(sessionId: sessionId, blockId: blockId), body: .json(.init(timeZone: timeZone)))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .conflict(let response):
        throw PracticeAPIError.conflict(code: try? response.body.json.error.code)
      case .unprocessableContent(let response):
        throw PracticeAPIError.invalid(code: try? response.body.json.error.code)
      default: throw APIError.unavailable
      }
    }
  }

  func stopSession(token: String, sessionId: String) async throws {
    try await perform(token) { client in
      switch try await client.createStudySessionStop(
        path: .init(sessionId: sessionId), body: .json(.init(timeZone: timeZone)))
      {
      case .ok: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func mistakes(token: String, goalId: String?, fixed: Bool, cursor: String?) async throws
    -> Components.Schemas.MistakeList
  {
    try await perform(token) { client in
      switch try await client.listCurrentUserMistakes(
        query: .init(
          goalId: goalId, limit: 50, status: fixed ? .fixed : .open, timeZone: timeZone,
          cursor: cursor))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func openMistakeLesson(token: String, mistakeId: String) async throws -> String {
    try await perform(token) { client in
      switch try await client.openMistakeLesson(path: .init(mistakeId: mistakeId)) {
      case .ok(let response): return try response.body.json.id
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func mistakePractice(token: String, goalId: String?, scope: MistakePracticeScope) async throws
    -> MistakePracticeSet
  {
    try await perform(token) { client in
      switch try await client.getCurrentUserMistakePractice(
        query: .init(
          blockId: scope.blockId, goalId: scope.goal(goalId), includeAllFormats: ._true,
          mockId: scope.mockId, skillId: scope.skillId, timeZone: timeZone))
      {
      case .ok(let response):
        let practice = try response.body.json

        return MistakePracticeSet(
          entries: try practice.practice.map { entry in
            MistakePracticeEntry(
              cause: entry.cause?.value1,
              drill: try PracticeJSON.recode(entry.drill),
              mistakeId: entry.mistakeId,
              questions: try entry.questions.map { try PracticeJSON.recode($0) },
              showing: entry.showing,
              lesson: try entry.lesson.map { try PracticeJSON.recode($0) },
              tutorAvailable: entry.tutorAvailable,
              missedQuestion: entry.snapshot.question)
          },
          trueFalseLabels: .init(practice.trueFalseLabels.value1))
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func answerMistake(
    token: String, mistakeId: String, itemId: String, showing: String, answer: PracticeAnswer,
    durationMs: Int, attemptId: String, runAnswerIds: [String], goalId: String?,
    scope: MistakePracticeScope
  ) async throws -> MistakePracticeGrade {
    let body: Components.Schemas.MistakePracticeAnswerInput = try PracticeJSON.recode(
      MistakeAnswerRequest(
        answer: answer, durationMs: min(durationMs, 3_600_000), itemId: itemId,
        showing: showing, stepId: nil, attemptId: attemptId,
        run: .init(answerIds: runAnswerIds, scope: scope, goalId: goalId), timeZone: timeZone))

    return try await perform(token) { client in
      switch try await client.createMistakePracticeAnswer(
        path: .init(mistakeId: mistakeId), body: .json(body))
      {
      case .ok(let response):
        let grade = try response.body.json

        return try MistakePracticeGrade(grade)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func answerLessonMistake(
    token: String, mistakeId: String, stepId: String, answer: LessonAnswer?, durationMs: Int,
    attemptId: String, runAnswerIds: [String], goalId: String?, scope: MistakePracticeScope
  ) async throws -> MistakePracticeGrade {
    let request = MistakeAnswerRequest(
      answer: LessonMistakeAnswer(answer), durationMs: min(durationMs, 3_600_000),
      itemId: nil, showing: nil, stepId: stepId, attemptId: attemptId,
      run: .init(answerIds: runAnswerIds, scope: scope, goalId: goalId), timeZone: timeZone)
    let body: Components.Schemas.MistakePracticeAnswerInput = try PracticeJSON.recode(request)
    return try await perform(token) { client in
      switch try await client.createMistakePracticeAnswer(
        path: .init(mistakeId: mistakeId), body: .json(body))
      {
      case .ok(let response): return try MistakePracticeGrade(response.body.json)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  /// Names the run's scope and format filter as its read did, so the answer says whether another
  /// batch is left to practice. A day block's finish also names the mistakes the run left out
  /// because this build can't show them: the block counts them as served, so it ends, and they stay
  /// open.
  func finishMistakePractice(
    token: String, answerIds: [String], unplayableMistakeIds: [String] = [], goalId: String?,
    scope: MistakePracticeScope
  ) async throws -> Components.Schemas.MistakePracticeCompletion {
    let body = Components.Schemas.MistakePracticeFinishInput(
      answerIds: answerIds, blockId: scope.blockId, ended: true, goalId: scope.goal(goalId),
      includeAllFormats: true, mockId: scope.mockId, skillId: scope.skillId, timeZone: timeZone,
      unplayableMistakeIds: scope.blockId == nil || unplayableMistakeIds.isEmpty
        ? nil : unplayableMistakeIds)

    return try await perform(token) { client in
      switch try await client.createMistakePracticeCompletion(body: .json(body)) {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func pattern(token: String, patternId: String) async throws -> Components.Schemas.MistakePattern {
    try await perform(token) { client in
      switch try await client.getMistakePattern(path: .init(patternId: patternId)) {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func practicePattern(token: String, patternId: String, answers: [String], requestId: String)
    async throws
    -> Components.Schemas.MistakePatternPracticeResult
  {
    try await perform(token) { client in
      switch try await client.practiceMistakePattern(
        path: .init(patternId: patternId),
        body: .json(.init(answers: answers, requestId: requestId, timeZone: timeZone)))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func dismissPattern(token: String, patternId: String) async throws {
    try await perform(token) { client in
      switch try await client.dismissMistakePattern(path: .init(patternId: patternId)) {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func testOut(token: String, goalId: String, chapterId: String) async throws -> TestOutLoad {
    try await perform(token) { client in
      switch try await client.getChapterTestOut(path: .init(goalId: goalId, chapterId: chapterId)) {
      case .ok(let response):
        guard case .ChapterTestOut(let test) = try response.body.json else {
          return .nothingToSkip
        }

        return .test(
          TestOutTest(
            chapterTitle: test.chapterTitle, needsItems: test.needsItems, passMark: test.passMark,
            questions: try test.questions.map { try PracticeJSON.recode($0) },
            trueFalseLabels: .init(test.trueFalseLabels)))
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  /// Nil for a test-out never sent: the chapter's test opens instead.
  func recordedTestOut(token: String, goalId: String, chapterId: String, requestId: String)
    async throws -> Components.Schemas.ChapterTestOutRecord?
  {
    try await perform(token) { client in
      switch try await client.getChapterTestOutResult(
        path: .init(goalId: goalId, chapterId: chapterId, requestId: requestId))
      {
      case .ok(let response): return try response.body.json
      case .notFound, .badRequest: return nil
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func writeTestOut(token: String, goalId: String, chapterId: String) async throws
    -> PracticeGenerationStart
  {
    try await perform(token) { client in
      switch try await client.createChapterTestOutGeneration(
        path: .init(goalId: goalId, chapterId: chapterId))
      {
      case .ok(let response):
        guard case .TestOutGeneration(let generation) = try response.body.json else {
          return .nothingToSkip
        }
        return generation.status == .ready
          ? .ready : .generating(generationId: generation.generationId)
      case .accepted(let response):
        return .generating(generationId: try response.body.json.generationId)
      case .code402(let response):
        throw PracticeAPIError(
          writingRefused: voiceRefusal(status: 402, error: try? response.body.json))
      case .forbidden(let response):
        throw PracticeAPIError(
          writingRefused: voiceRefusal(status: 403, error: try? response.body.json))
      case .tooManyRequests(let response):
        throw PracticeAPIError(
          writingRefused: voiceRefusal(status: 429, error: try? response.body.json))
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func submitTestOut(
    token: String, goalId: String, chapterId: String, answers: [PracticeChoiceAnswer],
    requestId: String
  ) async throws -> Components.Schemas.ChapterTestOutResult? {
    let body = try PracticeJSON.recode(
      ChapterTestOutBody(answers: answers.map(\.sent), requestId: requestId, timeZone: timeZone),
      as: Components.Schemas.ChapterTestOutInput.self)

    return try await perform(token) { client in
      switch try await client.submitChapterTestOut(
        path: .init(goalId: goalId, chapterId: chapterId), body: .json(body))
      {
      case .ok(let response):
        guard case .ChapterTestOutResult(let result) = try response.body.json else { return nil }
        return result
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func undoPlanChange(token: String, goalId: String, changeId: String) async throws {
    try await perform(token) { client in
      switch try await client.decidePlanChange(
        path: .init(goalId: goalId, changeId: changeId),
        body: .json(.init(status: .undone, timeZone: timeZone)))
      {
      case .ok: return
      case .unauthorized: throw APIError.unauthorized
      case .conflict: throw PracticeAPIError.conflict(code: nil)
      default: throw APIError.unavailable
      }
    }
  }

  func challenge(token: String, planItemId: String) async throws -> Components.Schemas.Challenge {
    try await perform(token) { client in
      switch try await client.getChallenge(
        path: .init(planItemId: planItemId), query: .init(timeZone: timeZone))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func writeChallenge(token: String, planItemId: String) async throws -> PracticeGenerationStart {
    try await perform(token) { client in
      switch try await client.createChallengeGeneration(path: .init(planItemId: planItemId)) {
      case .ok(let response):
        let generation = try response.body.json
        return generation.status == .ready
          ? .ready : .generating(generationId: generation.generationId)
      case .accepted(let response):
        return .generating(generationId: try response.body.json.generationId)
      case .code402(let response):
        throw PracticeAPIError(
          writingRefused: voiceRefusal(status: 402, error: try? response.body.json))
      case .forbidden(let response):
        throw PracticeAPIError(
          writingRefused: voiceRefusal(status: 403, error: try? response.body.json))
      case .tooManyRequests(let response):
        throw PracticeAPIError(
          writingRefused: voiceRefusal(status: 429, error: try? response.body.json))
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  /// Nil while a mock's questions are still being written: nothing started.
  func startChallenge(token: String, planItemId: String, afterWriting: Bool) async throws
    -> Components.Schemas.ChallengeStart?
  {
    try await perform(token) { client in
      switch try await client.startChallenge(
        path: .init(planItemId: planItemId),
        body: .json(.init(afterWriting: afterWriting ? true : nil, timeZone: timeZone)))
      {
      case .ok(let response): return try response.body.json
      case .accepted: return nil
      case .code402: throw PracticeAPIError.plusRequired
      case .forbidden(let response):
        let refusal = voiceRefusal(status: 403, error: try? response.body.json)
        if refusal.code == "SIGN_UP_REQUIRED" {
          throw PracticeAPIError.limit(.signUpRequired)
        }
        throw APIError.unavailable
      case .conflict(let response):
        let problem = try response.body.json
        if let groups = pendingChoice(problem) {
          throw PracticeAPIError.needsExamChoice(groups)
        }
        throw PracticeAPIError.conflict(code: problem.error.code)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func mockScheduleDates(token: String, itemId: String) async throws -> [String] {
    try await perform(token) { client in
      switch try await client.getMockScheduleDates(
        path: .init(planItemId: itemId), query: .init(timeZone: timeZone))
      {
      case .ok(let response): return try response.body.json.dates
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func changeMockSchedule(token: String, itemId: String, date: String?) async throws -> String {
    try await clients.perform(token: token, sendingNull: ["date"]) { client in
      switch try await client.changeMockSchedule(
        path: .init(planItemId: itemId), body: .json(.init(timeZone: timeZone, date: date)))
      {
      case .ok(let response): return try response.body.json.changeId
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func undoMockSchedule(token: String, itemId: String, changeId: String) async throws {
    try await perform(token) { client in
      switch try await client.undoMockSchedule(
        path: .init(planItemId: itemId, changeId: changeId), query: .init(timeZone: timeZone))
      {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func moveChallenge(token: String, planItemId: String) async throws
    -> Components.Schemas.ChallengeMove
  {
    try await perform(token) { client in
      switch try await client.moveChallenge(
        path: .init(planItemId: planItemId), body: .json(.init(timeZone: timeZone)))
      {
      case .ok(let response): return try response.body.json
      case .unprocessableContent(let response):
        // Why the plan refused the move: moveBeforeNextMonday, mockCollision, badMove, ...
        throw PracticeAPIError.invalid(code: try? response.body.json.error.details.reason)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func undoChallengeMove(token: String, planItemId: String, changeId: String) async throws
    -> Components.Schemas.ChallengeMoveUndo
  {
    try await perform(token) { client in
      switch try await client.undoChallengeMove(
        path: .init(planItemId: planItemId, changeId: changeId), query: .init(timeZone: timeZone))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func checkpoint(token: String, blockId: String) async throws -> CheckpointLoad {
    try await perform(token) { client in
      switch try await client.getCheckpoint(path: .init(blockId: blockId)) {
      case .ok(let response):
        let checkpoint = try response.body.json

        return CheckpointLoad(
          checkpoint: checkpoint,
          questions: try checkpoint.questions.map { try PracticeJSON.recode($0) },
          trueFalseLabels: .init(checkpoint.trueFalseLabels))
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  /// A run that ends without the ready step fails the wait.
  func waitForQuestions(token: String, generationId: String?, readyStep: String) async throws {
    guard let generationId else { return }

    for try await event in clients.generationEvents(id: generationId, token: token)
    where event.step == readyStep && event.status == "completed" {
      return
    }

    throw APIError.unavailable
  }

  func notebookPattern(token: String, goalId: String) async throws -> NoticedPattern? {
    try await perform(token) { client in
      switch try await client.getGoalMistakePattern(path: .init(goalId: goalId)) {
      case .ok(let response):
        return try response.body.json.pattern.map {
          NoticedPattern(id: $0.id, isTypos: $0.kind == .typos, title: $0.title)
        }
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  private func perform<Output: Sendable>(
    _ token: String, operation: @Sendable (Client) async throws -> Output
  ) async throws -> Output {
    do {
      return try await operation(clients.makeClient(token: token))
    } catch let error as PracticeAPIError {
      throw error
    } catch {
      throw apiError(from: error)
    }
  }
}

struct PracticeChoiceAnswer: Equatable, Codable {
  var answer: PracticeAnswer
  var durationMs: Int
  var itemId: String

  /// As the API takes it: a duration past an hour counts as an hour.
  var sent: Self {
    var sent = self
    sent.durationMs = min(durationMs, 3_600_000)
    return sent
  }
}

private struct ChapterTestOutBody: Encodable {
  let answers: [PracticeChoiceAnswer]
  let requestId: String
  let timeZone: String
}

extension PracticeTrueFalseLabels {
  init(_ labels: Components.Schemas.TrueFalseLabels) {
    self = labels == .rightWrong ? .rightWrong : .trueFalse
  }
}

private struct MistakeAnswerRequest<Answer: Encodable>: Encodable {
  struct Run: Encodable {
    let answerIds: [String]
    let blockId: String?
    let goalId: String?
    let mockId: String?

    init(answerIds: [String], scope: MistakePracticeScope, goalId: String?) {
      self.answerIds = answerIds
      blockId = scope.blockId
      self.goalId = scope.goal(goalId)
      mockId = scope.mockId
    }
  }
  let answer: Answer
  let durationMs: Int
  let itemId: String?
  /// The question's entry's order, so the answer is graded as it was shown; a lesson screen has none.
  let showing: String?
  let stepId: String?
  let attemptId: String
  let run: Run
  let timeZone: String
}

/// Why a say-it was answered by listening instead of out loud.
enum SayItListeningReason: String, Encodable, Sendable {
  case cantTalk
  case noMicrophone
  case helpRefused
}

enum SayItListenOutcome: Sendable {
  case answered(LessonStepResult)
  case alreadyAnswered
  case blockNotActive
}

private struct SayItListeningRequest: Encodable {
  let answer: LessonAnswer
  let attemptId: String
  let durationMs: Int
  let reason: SayItListeningReason
  let stepId: String
  let timeZone: String
}

private struct LessonMistakeAnswer: Encodable {
  let value: LessonAnswer?
  init(_ value: LessonAnswer?) { self.value = value }
  private enum CodingKeys: String, CodingKey { case dontKnow }
  func encode(to encoder: any Encoder) throws {
    if let value {
      try value.encode(to: encoder)
    } else {
      var container = encoder.container(keyedBy: CodingKeys.self)
      try container.encode(true, forKey: .dontKnow)
    }
  }
}

extension MistakePracticeGrade {
  init(_ grade: Components.Schemas.MistakePracticeFeedback) throws {
    self.init(
      answerId: grade.answerId, correctAnswer: try? PracticeJSON.recode(grade.correctAnswer),
      explanation: grade.explanation, fixed: grade.fixed, fixedMistakeIds: grade.fixedMistakeIds,
      isCorrect: grade.isCorrect,
      reached: try PracticeJSON.recode(grade.reached), trap: grade.trap,
      requiresLaterDay: grade.requiresLaterDay,
      lessonResult: grade.lessonResult.map { LessonStepResult($0.value1) },
      workedSteps: grade.workedSteps)
  }
}
