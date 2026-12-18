import Foundation

/// Resuming can hit the free plan's limit on active goals.
enum GoalStatusOutcome: Equatable, Sendable {
  case failed
  case limitReached
  case saved
}

enum GoalStatusChange: String, Sendable {
  case active
  case archived
  case paused
}

enum OutlineRequest: Equatable, Sendable {
  case limit(HelpLimit)
  case started
  /// The plan has nothing left to write for the topic: studied, settled or left out.
  case unavailable
}

protocol PlanAPIClient: Sendable {
  func plan(token: String, goalId: String) async throws -> GoalPlan
  func planChanged(token: String, goalId: String, since: Date) async throws -> Bool
  func syllabus(token: String, goalId: String) async throws -> GoalSyllabus
  func standing(token: String, goalId: String) async throws -> GoalStanding
  func languageStanding(token: String, goalId: String) async throws -> LanguageStanding
  func languageUnits(token: String, goalId: String) async throws -> LanguageUnitsOverview
  func planEnd(token: String, goalId: String) async throws -> PlanEnd
  func setStatus(token: String, goalId: String, status: GoalStatusChange) async throws
    -> GoalStatusOutcome
  func rename(token: String, goalId: String, displayName: String) async throws -> Bool
  func change(token: String, goalId: String, edits: [PlanEdit]) async throws -> PlanChangeOutcome
  /// Nil when the plan can't take the change.
  func preview(token: String, goalId: String, edits: [PlanEdit]) async throws -> PlanChangePreview?
  /// False when the change is out of date: answered elsewhere, or the plan moved on.
  /// The change as it stands after the answer; nil when it can't take that answer anymore.
  func decide(
    token: String, goalId: String, changeId: String, decision: PlanChangeDecision,
    quote: PlanChangeQuote?
  ) async throws -> TodayView.PlanChange?
  /// The learner's switches on an exam goal's Focus test.
  func updateFocusTest(token: String, goalId: String, controls: FocusTestControls) async throws
    -> FocusTestSummary
  /// Replaces the choice's whole pick.
  func chooseExamOption(token: String, goalId: String, group: String, subjects: [String])
    async throws -> PlanChangeOutcome
  /// A setup lesson not written yet is chosen again once its run writes it.
  func chooseTools(
    token: String, goalId: String, tools: [String], choice: ToolChoice, system: String?,
    whileWriting: @escaping @MainActor () -> Void
  ) async throws -> PlanChangeOutcome
  func basesAdvice(token: String, goalId: String) async throws -> PlanBasesAdvice
  func continueAtNextLevel(token: String, goalId: String) async throws -> Bool
  func skipAlphabet(token: String, goalId: String) async throws -> Bool
  /// Brings back one row of the plan's `skipped`, or one lesson of a row. False when the plan
  /// changed while it saved.
  func addBack(token: String, goalId: String, key: String) async throws -> Bool
  func goalGenerationId(token: String, goalId: String) async throws -> String?
  func restartGeneration(token: String, goalId: String) async throws -> String?
  func generationEvents(id: String, token: String) -> AsyncThrowingStream<GenerationEvent, Error>
  func outline(token: String, goalId: String, skillId: String) async throws -> SkillOutline
  func createOutline(token: String, goalId: String, skillId: String) async throws -> OutlineRequest
}

private struct PlanChangeRequest: Encodable {
  let operations: [PlanEdit]
  let timeZone: String
}

struct PlanChangeResult: Decodable {
  let change: AppliedPlanChange?
  let reason: UnchangedReason?
  let status: String

  var outcome: PlanChangeOutcome {
    guard status == "applied" else {
      return .unchanged(reason)
    }

    guard let change else {
      return .saved
    }

    // The latest change, undone: what it says it did is what the plan no longer does.
    return change.status == "undone" ? .undone : .applied(change)
  }
}

private struct ExamChoiceRequest: Encodable {
  let group: String
  let subjects: [String]
  let timeZone: String
}

private struct ToolChoiceRequest: Encodable {
  let choice: String
  let system: String?
  let timeZone: String
  let tools: [String]
}

struct PlanAPI: PlanAPIClient {
  let clients: APIClientFactory
  /// Changing the plan and choosing a focus are steps, which can finish their mission.
  var moments: MissionMomentInbox?

  private var timeZone: String { TimeZone.current.identifier }

  func plan(token: String, goalId: String) async throws -> GoalPlan {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalPlan(path: .init(goalId: goalId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func planChanged(token: String, goalId: String, since: Date) async throws -> Bool {
    try await clients.planChanged(token: token, goalId: goalId, since: since, watch: .plan)
  }

  func syllabus(token: String, goalId: String) async throws -> GoalSyllabus {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalSyllabus(path: .init(goalId: goalId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func standing(token: String, goalId: String) async throws -> GoalStanding {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalProgress(path: .init(goalId: goalId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func languageStanding(token: String, goalId: String) async throws -> LanguageStanding {
    try await clients.perform(token: token) { client in
      switch try await client.getLanguageProgress(path: .init(goalId: goalId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func languageUnits(token: String, goalId: String) async throws -> LanguageUnitsOverview {
    try await clients.perform(token: token) { client in
      switch try await client.getLanguageUnits(path: .init(goalId: goalId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound, .unprocessableContent: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func planEnd(token: String, goalId: String) async throws -> PlanEnd {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalMap(path: .init(goalId: goalId)) {
      case .ok(let response):
        return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func setStatus(token: String, goalId: String, status: GoalStatusChange) async throws
    -> GoalStatusOutcome
  {
    try await clients.perform(token: token) { client in
      let status = Components.Schemas.GoalUpdateInput.StatusPayload(rawValue: status.rawValue)
      switch try await client.updateGoal(
        path: .init(goalId: goalId), body: .json(.init(status: status)))
      {
      case .ok: return .saved
      case .unauthorized: throw APIError.unauthorized
      case .tooManyRequests: return .limitReached
      default: return .failed
      }
    }
  }

  func rename(token: String, goalId: String, displayName: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      switch try await client.updateGoal(
        path: .init(goalId: goalId), body: .json(.init(displayName: displayName)))
      {
      case .ok: return true
      case .unauthorized: throw APIError.unauthorized
      default: return false
      }
    }
  }

  func change(token: String, goalId: String, edits: [PlanEdit]) async throws -> PlanChangeOutcome {
    let (body, json) = try changeBody(edits)

    return try await clients.perform(token: token, body: json) { client in
      switch try await client.createPlanChange(path: .init(goalId: goalId), body: .json(body)) {
      case .ok(let response): return try await heard(try response.body.json)
      case .unprocessableContent: return .invalid
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  private func heard(_ result: Components.Schemas.PathChangeResult) async throws
    -> PlanChangeOutcome
  {
    await moments?.hear(result.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
    return try (PracticeJSON.recode(result) as PlanChangeResult).outcome
  }

  /// Doesn't save the change.
  func preview(token: String, goalId: String, edits: [PlanEdit]) async throws -> PlanChangePreview?
  {
    let (body, json) = try changeBody(edits)

    return try await clients.perform(token: token, body: json) { client in
      switch try await client.previewPlanChange(path: .init(goalId: goalId), body: .json(body)) {
      case .ok(let response):
        return try PracticeJSON.recode(try response.body.json)
      case .unprocessableContent: return nil
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func decide(
    token: String, goalId: String, changeId: String, decision: PlanChangeDecision,
    quote: PlanChangeQuote?
  ) async throws -> TodayView.PlanChange? {
    let body = try PlanChangeDecisionBody(decision, quote: quote, timeZone: timeZone).input

    return try await clients.perform(token: token) { client in
      switch try await client.decidePlanChange(
        path: .init(goalId: goalId, changeId: changeId), body: .json(body))
      {
      case .ok(let response):
        let change = try response.body.json

        // "Not now" and Undo are no step.
        if decision == .applied {
          await moments?.hear(change.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
        }

        return try PracticeJSON.recode(change)
      case .conflict, .unprocessableContent: return nil
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func updateFocusTest(token: String, goalId: String, controls: FocusTestControls) async throws
    -> FocusTestSummary
  {
    let body: Components.Schemas.FocusTestControlsInput = try PracticeJSON.recode(controls)

    return try await clients.perform(token: token) { client in
      switch try await client.updateGoalFocusTest(path: .init(goalId: goalId), body: .json(body)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func chooseExamOption(token: String, goalId: String, group: String, subjects: [String])
    async throws -> PlanChangeOutcome
  {
    let body: Components.Schemas.ExamChoiceInput = try PracticeJSON.recode(
      ExamChoiceRequest(group: group, subjects: subjects, timeZone: timeZone))

    return try await clients.perform(token: token) { client in
      switch try await client.createPlanExamChoice(path: .init(goalId: goalId), body: .json(body)) {
      case .ok(let response): return try await heard(try response.body.json)
      case .unprocessableContent: return .invalid
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func chooseTools(
    token: String, goalId: String, tools: [String], choice: ToolChoice, system: String?,
    whileWriting: @escaping @MainActor () -> Void
  ) async throws -> PlanChangeOutcome {
    let body: Components.Schemas.PlanToolChoiceInput = try PracticeJSON.recode(
      ToolChoiceRequest(choice: choice.rawValue, system: system, timeZone: timeZone, tools: tools))

    return try await clients.sendOnceWritten(token: token, whileWriting: whileWriting) {
      try await clients.perform(token: token) { client in
        switch try await client.createPlanToolChoice(path: .init(goalId: goalId), body: .json(body))
        {
        case .ok(let response): return .done(try await heard(try response.body.json))
        case .accepted(let response):
          return .writing(generationID: try response.body.json.generationId)
        case .unprocessableContent: return .done(.invalid)
        case .unauthorized: throw APIError.unauthorized
        case .notFound: throw APIError.notFound
        default: throw APIError.unavailable
        }
      }
    }
  }

  func basesAdvice(token: String, goalId: String) async throws -> PlanBasesAdvice {
    try await clients.perform(token: token) { client in
      switch try await client.createPlanBasesAdvice(path: .init(goalId: goalId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func continueAtNextLevel(token: String, goalId: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      switch try await client.continueGoalAtNextLevel(path: .init(goalId: goalId)) {
      case .ok, .created: return true
      case .conflict, .unprocessableContent: return false
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func skipAlphabet(token: String, goalId: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      switch try await client.skipAlphabetIntro(path: .init(goalId: goalId)) {
      case .noContent: return true
      case .unprocessableContent: return false
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func addBack(token: String, goalId: String, key: String) async throws -> Bool {
    try await clients.perform(token: token) { client in
      switch try await client.addBackToPlan(
        path: .init(goalId: goalId), body: .json(.init(key: key)))
      {
      case .ok(let response):
        let missions = try response.body.json.onboardingMissions
        await moments?.hear(missions.flatMap { OnboardingMissions($0.value1) })
        return true
      case .conflict: return false
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func goalGenerationId(token: String, goalId: String) async throws -> String? {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalGeneration(path: .init(goalId: goalId)) {
      case .ok(let response): return try response.body.json.generationId
      case .notFound: return nil
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  /// Only from the learner's tap.
  func restartGeneration(token: String, goalId: String) async throws -> String? {
    try await clients.perform(token: token) { client in
      switch try await client.createGoalGeneration(path: .init(goalId: goalId)) {
      case .accepted(let response): return try response.body.json.generationId
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func generationEvents(id: String, token: String) -> AsyncThrowingStream<GenerationEvent, Error> {
    clients.generationEvents(id: id, token: token)
  }

  func outline(token: String, goalId: String, skillId: String) async throws -> SkillOutline {
    try await clients.perform(token: token) { client in
      switch try await client.getSkillOutline(path: .init(goalId: goalId, skillId: skillId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  /// Only from the learner's tap.
  func createOutline(token: String, goalId: String, skillId: String) async throws -> OutlineRequest
  {
    try await clients.perform(token: token) { client in
      switch try await client.createSkillOutlineGeneration(
        path: .init(goalId: goalId, skillId: skillId))
      {
      case .ok, .accepted: return .started
      case .unprocessableContent: return .unavailable
      case .code402(let response): return Self.outlineLimit(try? response.body.json, status: 402)
      case .forbidden(let response): return Self.outlineLimit(try? response.body.json, status: 403)
      case .tooManyRequests(let response):
        return Self.outlineLimit(try? response.body.json, status: 429)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  private static func outlineLimit(_ error: Components.Schemas._Error?, status: Int)
    -> OutlineRequest
  {
    .limit(
      voiceRefusal(status: status, error: error).limit ?? .limitReached(period: .day, tier: .free))
  }

  /// A change's body, sent as its own JSON: the generated types drop a `null` date, which is how a
  /// change clears it.
  private func changeBody(_ edits: [PlanEdit]) throws -> (
    Components.Schemas.PathPlanChangeInput, Data
  ) {
    let json = try JSONEncoder().encode(PlanChangeRequest(operations: edits, timeZone: timeZone))
    return (try JSONDecoder().decode(Components.Schemas.PathPlanChangeInput.self, from: json), json)
  }
}

extension APIClientFactory {
  func planChanged(
    token: String, goalId: String, since: Date, watch: Components.Schemas.PlanWatch
  ) async throws -> Bool {
    try await perform(token: token) { client in
      switch try await client.getPlanChangedSince(
        path: .init(goalId: goalId), query: .init(since: since, watch: .init(value1: watch)))
      {
      case .ok(let response): return try response.body.json.changed
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}
