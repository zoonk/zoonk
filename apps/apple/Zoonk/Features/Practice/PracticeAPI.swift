import Foundation
import OpenAPIRuntime

/// Transport, sign-in and missing resources stay `APIError`.
enum PracticeAPIError: Error, Equatable, Sendable {
  case conflict(code: String?)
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

/// What a test-out covers: a chapter's topics, or a language level's.
enum TestOutScope: Hashable, Sendable {
  case chapter(String)
  case level(String)

  fileprivate var body: [String: String] {
    switch self {
    case .chapter(let id): ["chapterId": id]
    case .level(let level): ["level": level]
    }
  }
}

/// A test-out's sitting as the API answers it: its questions are the next ones to ask from
/// `answered` on, and `result` is set once it finished.
struct TestOutSitting: Equatable, Sendable {
  var sitting: Components.Schemas.TestOut
  var questions: [PracticeQuestion]

  var id: String { sitting.id }
  var labels: PracticeTrueFalseLabels { .init(sitting.trueFalseLabels) }
}

enum TestOutStart: Equatable, Sendable {
  case nothingToSkip
  /// `generationId` while its questions are being written.
  case started(TestOutSitting, generationId: String?)
}

struct MistakeLessonReplay: Equatable, Decodable {
  let lessonId: String
  let language: String
  let targetLanguage: String?
  let step: LessonStep
}

typealias MistakeListStatus = Operations.ListCurrentUserMistakes.Input.Query.StatusPayload

/// The original question first.
struct MistakePracticeEntry: Equatable, Identifiable {
  var cause: Components.Schemas.MistakeCause?
  var drill: PracticeDrill
  var ideasFirst: Bool
  var mistakeId: String
  var questions: [PracticeQuestion]
  /// The order this entry laid out its options in, sent back with an answer to its question.
  var showing: String
  struct Submission: Equatable {
    let answer: ActivityAnswer
    let grade: MistakePracticeGrade
  }
  var lesson: MistakeLessonReplay? = nil
  var draft: PracticeDraft?
  var submitted: Submission?
  var tutorAvailable = true
  var missedQuestion = ""

  var id: String { mistakeId }
}

struct MistakePracticeSet: Equatable {
  let roundId: String
  let progress: [Components.Schemas.MistakePracticeProgress]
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
  var workedSteps: [String] = []

  /// What ends the verdict's line: the entry is fixed, or waits for a right answer on another day.
  var notebookMark: VerdictSave? {
    if !fixedMistakeIds.isEmpty && lessonResult?.isCorrect != false { return .fixed }
    return requiresLaterDay ? .later : nil
  }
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
    try await clients.perform(token: token) { client in
      switch try await client.getStudyBlock(path: .init(sessionId: sessionId, blockId: blockId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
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

    return try await clients.perform(token: token) { client in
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

    return try await clients.perform(token: token) { client in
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

  /// `played` is what the device heard, for a block that plays a set.
  func finishStudyBlock(
    token: String, sessionId: String, blockId: String, played: PlayedSet? = nil
  ) async throws -> Components.Schemas.StudyBlockCompletion {
    let input = Components.Schemas.StudyBlockCompletionInput(
      played: played.map { .init(value1: $0) }, timeZone: timeZone)

    return try await clients.perform(token: token) { client in
      switch try await client.createStudyBlockCompletion(
        path: .init(sessionId: sessionId, blockId: blockId), body: .json(input))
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

  func mistakes(token: String, goalId: String?, status: MistakeListStatus, cursor: String?)
    async throws
    -> Components.Schemas.MistakeList
  {
    try await clients.perform(token: token) { client in
      switch try await client.listCurrentUserMistakes(
        query: .init(
          goalId: goalId, limit: 50, status: status, timeZone: timeZone,
          cursor: cursor))
      {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func openMistakeLesson(token: String, mistakeId: String) async throws -> String {
    try await clients.perform(token: token) { client in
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
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserMistakePractice(
        query: .init(
          blockId: scope.blockId, goalId: scope.goal(goalId), includeAllFormats: ._true,
          mockId: scope.mockId, resumePractice: ._true, skillId: scope.skillId, timeZone: timeZone))
      {
      case .ok(let response):
        let practice = try response.body.json

        return MistakePracticeSet(
          roundId: practice.roundId, progress: practice.progress,
          entries: try practice.practice.map { entry in
            MistakePracticeEntry(
              cause: entry.cause?.value1,
              drill: try PracticeJSON.recode(entry.drill),
              ideasFirst: entry.ideasFirst,
              mistakeId: entry.mistakeId,
              questions: try entry.questions.map { try PracticeJSON.recode($0) },
              showing: entry.showing,
              lesson: try entry.lesson.map { try PracticeJSON.recode($0) },
              draft: entry.draft?.value1,
              submitted: try entry.submitted.map {
                .init(
                  answer: try PracticeJSON.recode($0.answer),
                  grade: try MistakePracticeGrade($0.feedback))
              },
              tutorAvailable: entry.tutorAvailable,
              missedQuestion: entry.snapshot.question)
          },
          trueFalseLabels: .init(practice.trueFalseLabels.value1))
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func updateMistakePlace(token: String, mistakeId: String, run: MistakeRun, draft: PracticeDraft?)
    async throws
  {
    var input: [String: JSONValue] = [
      "roundId": .string(run.roundId), "mistakeId": .string(mistakeId),
      "timeZone": .string(timeZone),
      "draft": try draft.map { try JSONValue(encoding: $0) } ?? .null,
    ]
    input["blockId"] = run.blockId.map(JSONValue.string)
    input["goalId"] = run.goalId.map(JSONValue.string)
    input["mockId"] = run.mockId.map(JSONValue.string)
    input["skillId"] = run.skillId.map(JSONValue.string)
    let body = JSONValue.object(input)
    try await clients.perform(token: token) { client in
      switch try await client.updateMistakePracticePlace(body: .json(body)) {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func acknowledgeMistakeIdeas(token: String, mistakeId: String, run: MistakeRun) async throws {
    let body = Components.Schemas.MistakeIdeasInput(
      blockId: run.blockId, goalId: run.goalId, mockId: run.mockId, skillId: run.skillId,
      timeZone: timeZone, mistakeId: mistakeId, roundId: run.roundId)
    try await clients.perform(token: token) { client in
      switch try await client.acknowledgeMistakeIdeas(body: .json(body)) {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func answerMistake(
    token: String, mistakeId: String, itemId: String, showing: String, answer: PracticeAnswer,
    durationMs: Int, attemptId: String, run: MistakeRun
  ) async throws -> MistakePracticeGrade {
    try await submitMistake(
      token: token, mistakeId: mistakeId,
      request: MistakeAnswerRequest(
        answer: answer, durationMs: min(durationMs, 3_600_000), itemId: itemId,
        showing: showing, stepId: nil, attemptId: attemptId,
        run: run, timeZone: timeZone))
  }

  func answerLessonMistake(
    token: String, mistakeId: String, stepId: String, answer: LessonAnswer?, durationMs: Int,
    attemptId: String, run: MistakeRun, usedHelp: Bool? = nil, practiceRetry: Bool? = nil
  ) async throws -> MistakePracticeGrade {
    let request = MistakeAnswerRequest(
      answer: LessonMistakeAnswer(answer), durationMs: min(durationMs, 3_600_000),
      itemId: nil, showing: nil, stepId: stepId, attemptId: attemptId,
      run: run, timeZone: timeZone, usedHelp: usedHelp, practiceRetry: practiceRetry)
    return try await submitMistake(token: token, mistakeId: mistakeId, request: request)
  }

  private func submitMistake<Answer: Encodable>(
    token: String, mistakeId: String, request: MistakeAnswerRequest<Answer>
  ) async throws -> MistakePracticeGrade {
    let body: Components.Schemas.MistakePracticeAnswerInput = try PracticeJSON.recode(request)
    return try await clients.perform(token: token) { client in
      switch try await client.createMistakePracticeAnswer(
        path: .init(mistakeId: mistakeId), body: .json(body))
      {
      case .ok(let response): return try MistakePracticeGrade(response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  /// Names the run's scope and format filter as its read did, so the answer says whether another
  /// batch is left to practice. A day block's finish also names the mistakes the run left out
  /// because this build can't show them: the block counts them as served, so it ends, and they stay
  /// open.
  func finishMistakePractice(
    token: String, run: MistakeRun, unplayableMistakeIds: [String] = []
  ) async throws -> Components.Schemas.MistakePracticeCompletion {
    let body = Components.Schemas.MistakePracticeFinishInput(
      answerIds: run.answerIds, blockId: run.blockId, ended: true, goalId: run.goalId,
      includeAllFormats: true, mockId: run.mockId, roundId: run.roundId, skillId: run.skillId,
      timeZone: timeZone,
      unplayableMistakeIds: run.blockId == nil || unplayableMistakeIds.isEmpty
        ? nil : unplayableMistakeIds)

    return try await clients.perform(token: token) { client in
      switch try await client.createMistakePracticeCompletion(body: .json(body)) {
      case .ok(let response): return try response.body.json
      case .unauthorized: throw APIError.unauthorized
      case .unprocessableContent: throw PracticeAPIError.invalid(code: nil)
      default: throw APIError.unavailable
      }
    }
  }

  func pattern(token: String, patternId: String) async throws -> Components.Schemas.MistakePattern {
    try await clients.perform(token: token) { client in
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
    try await clients.perform(token: token) { client in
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
    try await clients.perform(token: token) { client in
      switch try await client.dismissMistakePattern(path: .init(patternId: patternId)) {
      case .noContent: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  /// Opens the learner's test-out of `scope`, or goes on with their open one. For a chapter it
  /// counts as AI help, so it can be refused.
  func startTestOut(token: String, goalId: String, scope: TestOutScope) async throws
    -> TestOutStart
  {
    let body = try PracticeJSON.recode(scope.body, as: Components.Schemas.TestOutScope.self)

    return try await clients.perform(token: token) { client in
      switch try await client.startTestOut(path: .init(goalId: goalId), body: .json(body)) {
      case .ok(let response):
        guard case .TestOut(let sitting) = try response.body.json else { return .nothingToSkip }
        return .started(try TestOutSitting(sitting), generationId: sitting.generationId)
      case .accepted(let response):
        let sitting = try response.body.json
        return .started(try TestOutSitting(sitting), generationId: sitting.generationId)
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
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func testOut(token: String, goalId: String, testOutId: String) async throws -> TestOutSitting {
    try await clients.perform(token: token) { client in
      switch try await client.getTestOut(path: .init(goalId: goalId, testOutId: testOutId)) {
      case .ok(let response): return try TestOutSitting(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .badRequest: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  /// Saves one answer without a verdict; the same answer sent again changes nothing.
  func answerTestOut(
    token: String, goalId: String, testOutId: String, answer: PracticeChoiceAnswer
  ) async throws {
    let sent = answer.sent
    let body = try PracticeJSON.recode(
      TestOutAnswerBody(
        answer: sent.answer, durationMs: sent.durationMs, itemId: sent.itemId, timeZone: timeZone),
      as: Components.Schemas.TestOutAnswerInput.self)

    try await clients.perform(token: token) { client in
      switch try await client.answerTestOut(
        path: .init(goalId: goalId, testOutId: testOutId), body: .json(body))
      {
      case .ok: return
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  /// Ends the sitting with the answers it has; finishing again answers with the same result.
  func finishTestOut(token: String, goalId: String, testOutId: String) async throws
    -> TestOutSitting
  {
    try await clients.perform(token: token) { client in
      switch try await client.finishTestOut(path: .init(goalId: goalId, testOutId: testOutId)) {
      case .ok(let response): return try TestOutSitting(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func undoPlanChange(token: String, goalId: String, changeId: String) async throws {
    try await clients.perform(token: token) { client in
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
    try await clients.perform(token: token) { client in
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
    try await clients.perform(token: token) { client in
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

  func startChallenge(token: String, planItemId: String, afterWriting: Bool) async throws
    -> Components.Schemas.ChallengeStart
  {
    try await clients.perform(token: token) { client in
      switch try await client.startChallenge(
        path: .init(planItemId: planItemId),
        body: .json(.init(afterWriting: afterWriting ? true : nil, timeZone: timeZone)))
      {
      case .ok(let response): return try response.body.json
      case .code402: throw PracticeAPIError.plusRequired
      case .forbidden(let response):
        let refusal = voiceRefusal(status: 403, error: try? response.body.json)
        if refusal.code == "SIGN_UP_REQUIRED" {
          throw PracticeAPIError.limit(.signUpRequired)
        }
        throw APIError.unavailable
      case .conflict(let response):
        throw PracticeAPIError.conflict(code: try response.body.json.error.code)
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func checkpoint(token: String, blockId: String) async throws -> CheckpointLoad {
    try await clients.perform(token: token) { client in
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

  func waitForQuestions(token: String, generationId: String?) async throws {
    guard let generationId else { return }

    try await clients.waitUntilWritten(id: generationId, token: token)
  }

  func notebookPattern(token: String, goalId: String) async throws -> NoticedPattern? {
    try await clients.perform(token: token) { client in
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

private struct TestOutAnswerBody: Encodable {
  let answer: PracticeAnswer
  let durationMs: Int
  let itemId: String
  let timeZone: String
}

extension TestOutSitting {
  init(_ sitting: Components.Schemas.TestOut) throws {
    self.init(
      sitting: sitting, questions: try sitting.questions.map { try PracticeJSON.recode($0) })
  }
}

extension PracticeTrueFalseLabels {
  init(_ labels: Components.Schemas.TrueFalseLabels) {
    self = labels == .rightWrong ? .rightWrong : .trueFalse
  }
}

struct MistakeRun: Encodable, Sendable {
  let answerIds: [String]
  let blockId: String?
  let goalId: String?
  let mockId: String?
  let roundId: String
  let skillId: String?

  init(roundId: String, answerIds: [String], scope: MistakePracticeScope, goalId: String?) {
    self.roundId = roundId
    self.answerIds = answerIds
    blockId = scope.blockId
    self.goalId = scope.goal(goalId)
    mockId = scope.mockId
    skillId = scope.skillId
  }
}

private struct MistakeAnswerRequest<Answer: Encodable>: Encodable {
  let answer: Answer
  let durationMs: Int
  let itemId: String?
  /// The question's entry's order, so the answer is graded as it was shown; a lesson screen has none.
  let showing: String?
  let stepId: String?
  let attemptId: String
  let run: MistakeRun
  let timeZone: String
  var usedHelp: Bool? = nil
  var practiceRetry: Bool? = nil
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
      answerId: grade.answerId,
      correctAnswer: grade.formattedAnswer.map(PracticeAnswer.text)
        ?? (try? PracticeJSON.recode(grade.correctAnswer)),
      explanation: grade.explanation, fixed: grade.fixed, fixedMistakeIds: grade.fixedMistakeIds,
      isCorrect: grade.isCorrect,
      reached: try PracticeJSON.recode(grade.reached), trap: grade.trap,
      requiresLaterDay: grade.requiresLaterDay,
      lessonResult: grade.lessonResult.map { LessonStepResult($0.value1) },
      workedSteps: grade.workedSteps)
  }
}
