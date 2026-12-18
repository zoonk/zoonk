import Foundation
import OpenAPIRuntime

protocol TutorAPIClient: Sendable {
  func thread(_ scope: TutorScope, cursor: String?, token: String) async throws -> TutorThreadPage
  func ask(
    _ scope: TutorScope, question: String, suggestion: String?, requestId: String, token: String
  ) async throws -> TutorAskedQuestion
  /// Throws `TutorFailure` when it's refused.
  func answer(questionId: String, token: String) -> AsyncThrowingStream<TutorAnswerEvent, Error>
  func question(id: String, token: String) async throws -> TutorTurn
  func decidePlanChange(
    goalId: String, changeId: String, decision: PlanChangeDecision, quote: PlanChangeQuote?,
    token: String
  ) async throws -> Components.Schemas.PathPlanChange
  /// False when one of the changes was undone or changed since.
  func undoMemoryChanges(_ changes: [TutorMemoryChange], token: String) async throws -> Bool
  /// Applies a teaching change (its plan change too) or undoes it; refused while its drawing is
  /// still being made. Nil when the plan moved on since, so Undo can't take its plan change back
  /// and nothing changed.
  func decideTeachingChange(
    changeId: String, decision: TeachingChangeDecision, quote: PlanChangeQuote?, token: String
  ) async throws -> Components.Schemas.TeachingChangeDecision?
  /// The question this learner keeps asking on screens like this one, worded for it; nil keeps the
  /// comparison.
  func learnedSuggestion(stepId: String, token: String) async throws -> String?
}

enum TeachingChangeDecision: String, Sendable {
  case applied
  case undone
}

enum PlanChangeDecision: String, Sendable {
  case applied
  case declined
  case undone
  /// Keeps the plan as the change left it, and stops asking.
  case seen
}

/// Which numbers a proposed change showed (its `quote`, opaque). An accept sends it back as it
/// came: core applies only those numbers, and otherwise answers with the change still proposed,
/// today's numbers and a new quote, for the learner to answer again.
typealias PlanChangeQuote = String

/// `PlanChangeDecisionInput`. An accept carries the quote the learner saw.
struct PlanChangeDecisionBody: Encodable {
  let status: String
  var timeZone: String? = TimeZone.current.identifier
  let quote: PlanChangeQuote?

  init(_ decision: PlanChangeDecision, quote: PlanChangeQuote?, timeZone: String? = nil) {
    status = decision.rawValue
    self.quote = quote
    self.timeZone = timeZone ?? TimeZone.current.identifier
  }

  var input: Components.Schemas.PathPlanChangeDecisionInput {
    get throws { try StudyJSON.recode(self) }
  }
}

/// `TeachingChangeDecisionInput`. Apply carries its plan change's quote as the learner saw it.
private struct TeachingChangeDecisionBody: Encodable {
  let status: String
  let quote: PlanChangeQuote?
  var timeZone = TimeZone.current.identifier

  var input: Components.Schemas.TeachingChangeDecisionInput {
    get throws { try StudyJSON.recode(self) }
  }
}

struct TutorAPI: TutorAPIClient {
  let clients: APIClientFactory

  func thread(_ scope: TutorScope, cursor: String?, token: String) async throws -> TutorThreadPage {
    let thread = try await clients.perform(token: token) { client in
      try await readThread(scope, cursor: cursor, client: client)
    }

    return thread.map(TutorThreadPage.init) ?? .empty
  }

  func ask(
    _ scope: TutorScope, question: String, suggestion: String?, requestId: String, token: String
  ) async throws -> TutorAskedQuestion {
    let request = Components.Schemas.CreateLessonQuestionRequest(
      context: scope.contextInput,
      question: question,
      requestId: requestId,
      suggestion: suggestion.flatMap(
        Components.Schemas.CreateLessonQuestionRequest.SuggestionPayload.init))

    let created = try await clients.perform(token: token) { client in
      try await createQuestion(scope, request: request, client: client)
    }

    return TutorAskedQuestion(
      turn: TutorTurn(created), missionMoment: created.missionMoment?.value1,
      onboardingMissions: created.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
  }

  func answer(questionId: String, token: String) -> AsyncThrowingStream<TutorAnswerEvent, Error> {
    AsyncThrowingStream { continuation in
      let task = Task {
        do {
          let output = try await clients.makeStreamingClient(token: token)
            .createLessonQuestionAnswer(path: .init(questionId: questionId))

          let body: HTTPBody

          switch output {
          case .ok(let response):
            body = try response.body.textEventStream
          case .code402(let response):
            throw TutorFailure(refused: 402, error: try? response.body.json)
          case .forbidden(let response):
            throw TutorFailure(refused: 403, error: try? response.body.json)
          case .tooManyRequests(let response):
            throw TutorFailure(refused: 429, error: try? response.body.json)
          case .unauthorized:
            throw APIError.unauthorized
          case .notFound:
            throw TutorFailure.gone
          case .badRequest, .conflict, .internalServerError, .undocumented:
            throw TutorFailure.failed
          }

          let chunks = body.asDecodedServerSentEventsWithJSONData(
            of: TutorAnswerChunk.self, while: { $0 != ArraySlice("[DONE]".utf8) })

          for try await chunk in chunks {
            if let event = try chunk.data?.event() {
              continuation.yield(event)
            }
          }

          continuation.finish()
        } catch {
          continuation.finish(throwing: requestError(from: error))
        }
      }

      continuation.onTermination = { _ in
        task.cancel()
      }
    }
  }

  func question(id: String, token: String) async throws -> TutorTurn {
    try await clients.perform(token: token) { client in
      switch try await client.getLessonQuestion(path: .init(questionId: id)) {
      case .ok(let response):
        return TutorTurn(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func decidePlanChange(
    goalId: String, changeId: String, decision: PlanChangeDecision, quote: PlanChangeQuote?,
    token: String
  ) async throws -> Components.Schemas.PathPlanChange {
    let body = try PlanChangeDecisionBody(decision, quote: quote).input

    return try await clients.perform(token: token) { client in
      let output = try await client.decidePlanChange(
        path: .init(goalId: goalId, changeId: changeId), body: .json(body))

      switch output {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .conflict, .unprocessableContent, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func decideTeachingChange(
    changeId: String, decision: TeachingChangeDecision, quote: PlanChangeQuote?, token: String
  ) async throws -> Components.Schemas.TeachingChangeDecision? {
    let body = try TeachingChangeDecisionBody(status: decision.rawValue, quote: quote).input

    return try await clients.perform(token: token) { client in
      let output = try await client.decideTeachingChange(
        path: .init(changeId: changeId), body: .json(body))

      switch output {
      case .ok(let response):
        return try response.body.json
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .conflict where decision == .undone:
        return nil
      case .badRequest, .conflict, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func learnedSuggestion(stepId: String, token: String) async throws -> String? {
    try await clients.perform(token: token) { client -> String? in
      switch try await client.getLearnedTutorSuggestion(path: .init(stepId: stepId)) {
      case .ok(let response):
        return try response.body.json?.value1.question
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func undoMemoryChanges(_ changes: [TutorMemoryChange], token: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      let output = try await client.createMemoryChangeReversal(
        body: .json(.init(changes: changes.map(\.reversalInput))))

      switch output {
      case .ok:
        return true
      case .conflict:
        return false
      case .unauthorized:
        throw APIError.unauthorized
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }
}

private func readThread(
  _ scope: TutorScope, cursor: String?, client: Client
) async throws -> Components.Schemas.LessonQuestionThread? {
  switch scope {
  case .plan(let goalId, let conversationId):
    let output = try await client.getBuddyConversationQuestionThread(
      path: .init(goalId: goalId, conversationId: conversationId),
      query: .init(contextKind: .plan, cursor: cursor))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  case .subject(let goalId, let subjectKey, _):
    let output = try await client.getSubjectQuestionThread(
      path: .init(goalId: goalId, subjectKey: subjectKey),
      query: .init(contextKind: .subject, cursor: cursor))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  case .chapter(let chapterId):
    let output = try await client.getChapterQuestionThread(
      path: .init(chapterId: chapterId), query: .init(contextKind: .chapter, cursor: cursor))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  case .mock(let blockId):
    let output = try await client.getMockQuestionThread(
      path: .init(blockId: blockId), query: .init(contextKind: .mock, cursor: cursor))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  case .lesson(let lessonId, _, _), .step(let lessonId, _, _, _, _, _):
    let stepId: String? = if case .step(_, let id, _, _, _, _) = scope { id } else { nil }
    let output = try await client.getLessonQuestionThread(
      path: .init(lessonId: lessonId),
      query: .init(
        contextKind: stepId == nil ? .lesson : nil, cursor: cursor, mistakeId: scope.mistakeId,
        stepId: stepId))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  case .item(let itemId, _, _, _):
    let output = try await client.getItemQuestionThread(
      path: .init(itemId: itemId), query: .init(cursor: cursor, mistakeId: scope.mistakeId))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  case .call(let callId, _, _, _):
    let output = try await client.getLanguageConversationQuestionThread(
      path: .init(conversationId: callId), query: .init(contextKind: .call, cursor: cursor))

    switch output {
    case .ok(let response): return try response.body.json?.value1
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    case .badRequest, .internalServerError, .undocumented: throw APIError.unavailable
    }
  }
}

private func createQuestion(
  _ scope: TutorScope, request: Components.Schemas.CreateLessonQuestionRequest, client: Client
) async throws -> Components.Schemas.CreatedLessonQuestion {
  switch scope {
  case .plan(let goalId, let conversationId):
    return try createdQuestion(
      try await client.createBuddyConversationQuestion(
        path: .init(goalId: goalId, conversationId: conversationId), body: .json(request)))
  case .subject(let goalId, let subjectKey, _):
    return try createdQuestion(
      try await client.createSubjectQuestion(
        path: .init(goalId: goalId, subjectKey: subjectKey), body: .json(request)))
  case .chapter(let chapterId):
    return try createdQuestion(
      try await client.createChapterQuestion(
        path: .init(chapterId: chapterId), body: .json(request)))
  case .mock(let blockId):
    return try createdQuestion(
      try await client.createMockQuestion(path: .init(blockId: blockId), body: .json(request)))
  case .lesson(let lessonId, _, _), .step(let lessonId, _, _, _, _, _):
    return try createdQuestion(
      try await client.createLessonQuestion(path: .init(lessonId: lessonId), body: .json(request)))
  case .item(let itemId, _, _, _):
    return try createdQuestion(
      try await client.createItemQuestion(path: .init(itemId: itemId), body: .json(request)))
  case .call(let callId, _, _, _):
    return try createdQuestion(
      try await client.createLanguageConversationQuestion(
        path: .init(conversationId: callId), body: .json(request)))
  }
}

/// Every create operation answers alike; each has its own generated output type.
private protocol CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion { get throws }
}

private func createdQuestion(_ output: some CreatedQuestionOutput) throws
  -> Components.Schemas.CreatedLessonQuestion
{
  try output.createdQuestion
}

private func createFailure(status: Int) -> Error {
  switch status {
  case 401: APIError.unauthorized
  case 404: TutorFailure.gone
  case 400, 422: TutorFailure.invalid
  // The question may have been saved before the error, so it's asked again with the same id.
  default: APIError.unavailable
  }
}

extension Operations.CreateBuddyConversationQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension Operations.CreateSubjectQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension Operations.CreateChapterQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension Operations.CreateMockQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension Operations.CreateLessonQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension Operations.CreateItemQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension Operations.CreateLanguageConversationQuestion.Output: CreatedQuestionOutput {
  var createdQuestion: Components.Schemas.CreatedLessonQuestion {
    get throws {
      switch self {
      case .created(let response): try response.body.json
      case .badRequest: throw createFailure(status: 400)
      case .unauthorized: throw createFailure(status: 401)
      case .code402(let response):
        throw TutorFailure(refused: 402, error: try? response.body.json)
      case .forbidden(let response):
        throw TutorFailure(refused: 403, error: try? response.body.json)
      case .tooManyRequests(let response):
        throw TutorFailure(refused: 429, error: try? response.body.json)
      case .notFound: throw createFailure(status: 404)
      case .conflict: throw TutorFailure.conflict
      case .unprocessableContent: throw createFailure(status: 422)
      case .internalServerError, .undocumented: throw createFailure(status: 500)
      }
    }
  }
}

extension TutorScope {
  fileprivate var contextInput: Components.Schemas.LessonQuestionContextInput {
    switch self {
    case .plan:
      .LessonQuestionContextInputKind(.init(kind: .plan))
    case .subject:
      .LessonQuestionContextInputKind(.init(kind: .subject))
    case .chapter:
      .LessonQuestionContextInputKind(.init(kind: .chapter))
    case .mock:
      .LessonQuestionContextInputKind(.init(kind: .mock))
    case .call:
      .LessonQuestionContextInputKind(.init(kind: .call))
    case .lesson(_, let stepIds, _):
      .LessonQuestionContextInputLesson(.init(kind: .lesson, stepIds: stepIds))
    case .step(_, let stepId, let stepNumber, let answer?, _, let mistakeId):
      .LessonQuestionContextInputAnswer(
        .init(
          answer: answer, kind: .answer, mistakeId: mistakeId, stepId: stepId,
          stepNumber: stepNumber))
    case .step(_, let stepId, let stepNumber, nil, _, let mistakeId):
      .LessonQuestionContextInputStep(
        .init(kind: .step, mistakeId: mistakeId, stepId: stepId, stepNumber: stepNumber))
    case .item(_, let blockId, let answered, let mistakeId):
      .LessonQuestionContextInputItem(
        .init(answered: answered, blockId: blockId, kind: .item, mistakeId: mistakeId))
    }
  }
}

extension TutorThreadPage {
  fileprivate init(_ thread: Components.Schemas.LessonQuestionThread) {
    self.init(
      turns: thread.questions.map(TutorTurn.init),
      hasMore: thread.hasMore,
      nextCursor: thread.nextCursor)
  }
}

extension TutorTurn {
  fileprivate init(_ question: Components.Schemas.LessonQuestion) {
    self.init(
      id: question.id,
      question: question.question,
      answer: question.answer,
      status: Status(rawValue: question.status.rawValue) ?? .failed,
      createdAt: question.createdAt,
      about: About(question.context),
      step: Step(question.context),
      planChange: question.planChange?.value1,
      toolOffer: question.toolOffer?.value1,
      figure: question.figure?.value1,
      teachingChange: question.teachingChange?.value1)
  }

  fileprivate init(_ question: Components.Schemas.CreatedLessonQuestion) {
    self.init(
      id: question.id,
      question: question.question,
      answer: question.answer,
      status: Status(rawValue: question.status.rawValue) ?? .failed,
      createdAt: question.createdAt,
      about: About(question.context),
      step: Step(question.context),
      planChange: question.planChange?.value1,
      toolOffer: question.toolOffer?.value1,
      figure: question.figure?.value1,
      teachingChange: question.teachingChange?.value1)
  }
}

extension TutorTurn.Step {
  fileprivate init?(_ context: Components.Schemas.LessonQuestionContext) {
    switch context {
    case .LessonQuestionContextStep(let step): self.init(id: step.stepId, number: step.stepNumber)
    case .LessonQuestionContextAnswer(let answer):
      self.init(id: answer.stepId, number: answer.stepNumber)
    case .LessonQuestionContextLesson, .LessonQuestionContextItem, .LessonQuestionContextKind,
      .LessonQuestionContextUnknown:
      return nil
    }
  }

}

extension TutorTurn.About {
  fileprivate init(_ context: Components.Schemas.LessonQuestionContext) {
    switch context {
    case .LessonQuestionContextLesson, .LessonQuestionContextUnknown: self = .lesson
    case .LessonQuestionContextItem(let item): self = item.answered ? .answer : .item
    case .LessonQuestionContextKind(let whole): self = Self(whole.kind.rawValue)
    case .LessonQuestionContextStep: self = .step
    case .LessonQuestionContextAnswer: self = .answer
    }
  }

  private init(_ kind: String) {
    switch kind {
    case "call": self = .call
    case "chapter": self = .chapter
    case "mock": self = .mock
    case "subject": self = .subject
    default: self = .plan
    }
  }
}

extension TutorMemoryChange {
  fileprivate var reversalInput: Components.Schemas.MemoryChangeReference {
    .init(factId: fact?.id, previousFactId: previous?.id)
  }
}

extension TutorFailure {
  /// A refused question or answer, read as main's `readRefusedLimit` reads it: 403 asks a guest to
  /// sign up, 402 a free learner to subscribe or come back, 429 to take a short break or come back.
  init(refused status: Int, error: Components.Schemas._Error?, receivedAt: Date = .now) {
    if error?.error.code == "PLUS_REQUIRED" {
      self = .plusRequired
      return
    }

    let refusal = VoiceRefusal(
      status: status, code: error?.error.code ?? "", details: error?.error.details,
      receivedAt: receivedAt)

    switch refusal.limit {
    case .signUpRequired:
      self = .signUpRequired
    case .slowDown(let until):
      self = .slowDown(until: until)
    case let limit?:
      self = .limit(limit)
    case nil:
      self = .failed
    }
  }
}

/// An AI SDK UI message chunk; chunks the conversation doesn't use decode to nothing.
struct TutorAnswerChunk: Decodable, Hashable, Sendable {
  private let type: String
  private let delta: String?
  private let data: Data?

  private enum CodingKeys: String, CodingKey {
    case type
    case delta
    case data
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    type = try container.decode(String.self, forKey: .type)
    delta = try container.decodeIfPresent(String.self, forKey: .delta)
    data = try container.decodeIfPresent(JSONData.self, forKey: .data)?.data
  }

  /// A malformed data part is skipped; an `error` chunk throws.
  func event() throws -> TutorAnswerEvent? {
    switch type {
    case "text-delta":
      return delta.map(TutorAnswerEvent.text)
    case "finish":
      return .finish
    case "error":
      throw TutorFailure.failed
    case "data-saved-answer":
      return decode(SavedAnswer.self).map { .savedAnswer($0.answer) }
    case "data-plan-change":
      return decode(Components.Schemas.PlanChange.self).map(TutorAnswerEvent.planChange)
    case "data-plan-changes-replaced":
      return decode(ReplacedChanges.self).map { .planChangesReplaced($0.ids) }
    case "data-tool-offer":
      return decode(Components.Schemas.TutorToolOffer.self).map(TutorAnswerEvent.toolOffer)
    case "data-figure":
      return decode(TutorFigure.self).map(TutorAnswerEvent.figure)
    case "data-teaching-change":
      return decode(Components.Schemas.TeachingChange.self).map(TutorAnswerEvent.teachingChange)
    case "data-memory":
      return decode([TutorMemoryChange].self).map(TutorAnswerEvent.memory)
    default:
      return nil
    }
  }

  private func decode<Value: Decodable>(_ type: Value.Type) -> Value? {
    guard let data else {
      return nil
    }

    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601WithFractionalSecondsOrNot
    return try? decoder.decode(type, from: data)
  }

  private struct SavedAnswer: Decodable {
    let answer: String
  }

  private struct ReplacedChanges: Decodable {
    let ids: [String]
  }
}

/// Raw JSON, so each part decodes it as its own type.
private struct JSONData: Decodable {
  let data: Data

  init(from decoder: any Decoder) throws {
    let value = try OpenAPIValueContainer(from: decoder)
    data = try JSONEncoder().encode(value)
  }
}

extension JSONDecoder.DateDecodingStrategy {
  /// The API's instants, with or without fractional seconds.
  fileprivate static let iso8601WithFractionalSecondsOrNot = custom { decoder in
    let text = try decoder.singleValueContainer().decode(String.self)

    if let date = try? Date(
      text, strategy: .iso8601.year().month().day().time(includingFractionalSeconds: true))
    {
      return date
    }

    return try Date(text, strategy: .iso8601)
  }
}
