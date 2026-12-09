import Foundation
import OpenAPIRuntime

typealias OnboardingDraft = Components.Schemas.OnboardingDraft
typealias OnboardingDraftSource = Components.Schemas.OnboardingDraftSource
typealias GoalOnboarding = Components.Schemas.Onboarding

extension GoalOnboarding {
  /// The draft the goal came from, which joins the attempt's events to the goal's.
  var onboardingID: String? {
    struct Details: Decodable {
      let onboardingId: String?
    }

    return (try? PracticeJSON.recode(goal.details, as: Details.self))?.onboardingId
  }

  var languageAimView: LanguageAimView? {
    languageAim.flatMap { try? PracticeJSON.recode($0, as: LanguageAimView.self) }
  }
}
typealias OnboardingAnswer = Components.Schemas.OnboardingAnswerInput
typealias GoalPlacement = Components.Schemas.Placement

/// Only product refusals; transport and session failures are `APIError`s.
enum OnboardingError: Error, Equatable, Sendable {
  /// Reading words hit a cap: small AI calls, or a guest's one goal (`USAGE_LIMIT_REACHED`).
  case limit(OnboardingLimit)
  /// Creating a goal hit the plan's goal limit (`GOAL_LIMIT_REACHED`).
  case goalLimit(OnboardingLimit)
  /// A guest once the day's AI budget all guests share is spent (`SIGN_UP_REQUIRED`).
  case signUpRequired
  /// Too many new goals at once (`SLOW_DOWN`).
  case slowDown
  case unsupported
  /// A schedule shorter than the goals typed together need, at least 5 minutes each
  /// (`DAY_TOO_SHORT`): `minutes` is the least the day takes.
  case dayTooShort(minutes: Int, goals: Int)
  /// The server didn't take a setup answer, such as an About you answer with memory off, so it's
  /// asked again (`UNPROCESSABLE_ENTITY`, `MEMORY_OFF`, `CONSENT_REQUIRED`).
  case refused
  /// Research already read this upload for an earlier ask, so it needs a different one
  /// (`UPLOAD_ALREADY_READ`).
  case alreadyRead
  /// Material sent with a goal is gone from the learner's uploads (`MATERIAL_UNAVAILABLE`): its
  /// ids, in the order sent. Nothing was saved or charged.
  case materialUnavailable(sourceIDs: [String])
  /// Material asked about is still being read, so nothing was charged (`materialReading`).
  case materialReading
  /// Nothing could be read on the material sent, so nothing was recorded (`UPLOAD_UNREADABLE`):
  /// its title, empty for pasted text.
  case unreadable(title: String)
  case failed(APIError)

  /// The server's own answer, as opposed to a request that may or may not have reached it.
  var isAnswer: Bool {
    if case .failed = self {
      return false
    }

    return true
  }
}

typealias SourceReadStatus = Components.Schemas.SourceReadStatus

struct AttachedSource: Decodable, Equatable, Identifiable, Sendable {
  let id: String
  let title: String?
  /// A photo or a scanned page is read after it's added; one with nothing to read stays attached,
  /// so the goal still knows what the learner wants to do with it.
  var readStatus: SourceReadStatus
  /// A goal sent with it found it gone, so the learner removes it and adds it again.
  var isUnavailable = false

  private enum CodingKeys: String, CodingKey {
    case id, title, readStatus
  }
}

struct MaterialInput: Encodable, Sendable {
  let kind: String
  var goalId: String?
  var language = OnboardingAPI.language
  var text: String?
  var url: String?
  var pathname: String?
  var fileName: String?
  var title: String?

  /// Named as its chip is, so the added source and a draft opened again keep that name.
  static func text(_ text: String, goal: (id: String, language: String)? = nil) -> MaterialInput {
    let title = PastedMaterial.title(of: text)
    return MaterialInput(kind: "text", text: text, title: title.isEmpty ? nil : title)
      .attached(to: goal)
  }

  static func link(_ url: String, goal: (id: String, language: String)? = nil) -> MaterialInput {
    MaterialInput(kind: "link", url: url).attached(to: goal)
  }

  static func file(
    _ pathname: String, fileName: String, goal: (id: String, language: String)? = nil
  ) -> MaterialInput {
    MaterialInput(kind: "file", pathname: pathname, fileName: fileName).attached(to: goal)
  }

  private func attached(to goal: (id: String, language: String)?) -> MaterialInput {
    guard let goal else {
      return self
    }

    var input = self
    input.goalId = goal.id
    input.language = goal.language
    return input
  }
}

/// A goal the learner typed but hasn't confirmed, kept to continue after leaving.
struct OnboardingResume: Decodable, Equatable, Sendable {
  struct Draft: Decodable, Equatable, Sendable {
    let draftId: String
    let prompt: String
  }

  let draft: Draft?
  let goalID: String?

  init(from decoder: Decoder) throws {
    let resume = try ResumeBody(from: decoder).resume
    if let resume, resume.kind == "draft", let id = resume.draftId, let prompt = resume.prompt {
      draft = Draft(draftId: id, prompt: prompt)
    } else {
      draft = nil
    }
    goalID = resume?.kind == "goal" ? resume?.goalId : nil
  }
}

private struct DayTooShortBody: Decodable {
  struct Body: Decodable {
    struct Details: Decodable {
      let goals: Int
      let minutes: Int
    }

    let code: String
    let details: Details?
  }

  let error: Body
}

private struct ResumeBody: Decodable {
  struct Resume: Decodable {
    let kind: String
    let draftId: String?
    let prompt: String?
    let goalId: String?
  }

  let resume: Resume?
}

struct MaterialAnswer: Decodable, Equatable, Sendable {
  struct Citation: Decodable, Equatable, Hashable, Sendable {
    let page: Int?
    let title: String
    /// `slide` for a deck's slide; a page or a section otherwise.
    let unit: String
  }

  let answer: String
  let citations: [Citation]
}

private struct BlobPresignRequest: Encodable {
  struct Payload: Encodable {
    let pathname: String
    let clientPayload: String? = nil
    let multipart = false

    private enum CodingKeys: String, CodingKey {
      case pathname, clientPayload, multipart
    }

    func encode(to encoder: any Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)
      try container.encode(pathname, forKey: .pathname)
      try container.encodeNil(forKey: .clientPayload)
      try container.encode(multipart, forKey: .multipart)
    }
  }

  let type = "blob.generate-presigned-url"
  let payload: Payload
}

/// Study days Sunday first.
struct ScheduleWeek: Hashable, Sendable {
  var studyDays: [Int]
  var weekendMinutes: Int?
}

private struct ScheduleWeekInput: Encodable {
  let studyDays: [Int]
  let weekendMinutes: Int?
  let dailyMinutes: Int?
  /// A language goal's other aim, answered as picking it would lay the plan out.
  let aim: String?

  init(week: ScheduleWeek, dailyMinutes: Int?, aim: String? = nil) {
    studyDays = week.studyDays
    weekendMinutes = week.weekendMinutes
    self.dailyMinutes = dailyMinutes
    self.aim = aim
  }
}

/// Whether the plan can answer the time question yet: not while it's built, while it owes placement
/// or while it waits for its exam's official documents to be read (`readingNotice`).
struct PlanReadiness: Equatable, Sendable {
  let ready: Bool
  let readingNotice: Bool
}

extension PlanReadiness {
  init(_ readiness: Components.Schemas.Onboarding.PlanReadinessPayload) {
    self.init(ready: readiness.ready, readingNotice: readiness.readingNotice)
  }
}

/// An answer about the plan, which isn't `ready` while the plan can't answer yet.
protocol PlanAnswer: Equatable, Sendable {
  var ready: Bool { get }
  var readingNotice: Bool { get }
}

extension PlanAnswer {
  var readiness: PlanReadiness { PlanReadiness(ready: ready, readingNotice: readingNotice) }
}

/// The day the goals typed together share, split as saving the schedule splits it: this goal's
/// minutes and the others' together.
struct DaySplit: Decodable, Equatable, Sendable {
  let mine: Int
  let others: Int
  let rest: Int
}

/// A daily time the time question offers, with core's split of it.
struct TimeChoice: Equatable, Sendable {
  let minutes: Int
  let split: DaySplit?
}

extension TimeChoice {
  init(_ choice: Components.Schemas.Onboarding.TimeChoicesPayloadPayload) {
    self.init(
      minutes: choice.minutes,
      split: choice.split.map { DaySplit(mine: $0.mine, others: $0.others, rest: $0.rest) })
  }
}

struct TimeAdvice: PlanAnswer, Decodable {
  /// When a goal without a date finishes at this time.
  let endDate: String?
  let finishReason: PlanForecast.Reason?
  /// For an exam studying everything: when everything ends at this time, once the plan holds it.
  let fullCourseEndDate: String?
  let precision: PlanForecast.Precision?
  let readingNotice: Bool
  let ready: Bool

  var forecast: PlanForecast? {
    PlanForecast(date: endDate, precision: precision, reason: finishReason)
  }
}

struct TimeToCover: PlanAnswer, Decodable {
  struct Suggested: Equatable, Sendable, Decodable {
    /// `focus` is what's worth most first, never to be said to cover everything.
    enum Kind: String, Sendable, Decodable {
      case everything
      case focus
    }

    let kind: Kind
    let minutes: Int
    let split: DaySplit?
  }

  /// For a goal that isn't an exam: the date its saved time covers everything by.
  let fittingDate: String?
  let pastDate: Bool
  let readingNotice: Bool
  let ready: Bool
  /// The time the question starts on, never more than 4 hours: what covers everything, else what's
  /// worth most first.
  let suggested: Suggested?
  let targetDate: String?
  let targetDateNamedMonth: Bool
}

struct LevelTest: Decodable, Equatable, Sendable {
  enum Status: String, Decodable, Sendable {
    case preparing
    case ready
  }

  enum Skill: String, Decodable, Sendable {
    case reading
    case listening
    case speaking
    case writing
  }

  struct Level: Decodable, Equatable, Identifiable, Sendable {
    let label: String
    /// From 0 to 5, A1 to C2.
    let score: Double
    let skill: Skill

    var id: Skill { skill }
  }

  struct Question: Decodable, Equatable, Sendable {
    struct Audio: Decodable, Equatable, Sendable {
      let url: URL
      /// How long the clip plays, when known.
      var durationMs: Int?
    }

    let id: String
    let options: [String]
    /// The text a reading question shows, or the message a listening one plays.
    let passage: String
    let question: String
    let skill: Skill
    /// A listening message's stored clip.
    let audio: Audio?
    /// The bank's run may still be voicing the message.
    var audioPending: Bool
    /// The wait for the message's clip stopped hearing back, so nothing said whether one is coming:
    /// the play button asks for the message, and skipping still skips this question only.
    var audioUnconfirmed = false

    private enum CodingKeys: String, CodingKey {
      case id, options, passage, question, skill, audio, audioPending
    }
  }

  struct Next: Decodable, Equatable, Sendable {
    /// `question`; `confirmation`, a question at the level the answers propose, where every right
    /// option is picked; or `done`.
    let kind: String
    let question: Question?

    var isQuestion: Bool { kind == "question" || kind == "confirmation" }
  }

  /// The open test; nil before one starts.
  var attemptId: String?
  /// The last finished test.
  var result: PlacementTestResult?
  let status: Status
  /// Set while a run writes the pair's questions.
  let startedAt: Date?
  let answered: Int?
  /// Whether stopping now saves something: at least one skill's questions are done. Only a ready
  /// test that's still open says so.
  var canStop: Bool?
  /// The test's ceiling, its check included, fixed before the first question.
  let total: Int
  /// About how long its questions take.
  let estimatedMinutes: Int
  let levels: [Level]?
  let next: Next?
}

struct OnboardingLimit: Decodable, Equatable, Sendable {
  let period: String
  let resource: String
  let tier: String
  var availableAt: String?

  var help: HelpLimit {
    .reached(
      period: period, tier: LearnerTier(rawValue: tier) ?? .free,
      availableAt: availableAt.flatMap(Date.init(serverInstant:)))
  }

  /// A guest's one goal and the free plan's active goals are lifted by an account or Plus, not by waiting.
  var isGoalLimit: Bool { ["activeGoals", "goal"].contains(resource) }
}

enum WaitlistOutcome: Equatable {
  case joined
  /// A visitor or guest: an account is how they're told when lessons are ready.
  case signInRequired
}

struct OnboardingAPI: Sendable {
  let clients: APIClientFactory

  func understand(goal: String, material: SentMaterial, token: String) async throws
    -> OnboardingDraft
  {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalUnderstanding(
        body: .json(
          .init(
            goal: goal,
            language: Self.language,
            materialIntent: material.intent,
            sourceIds: material.sourceIDs,
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .created(let response):
      return try response.body.json
    case .accepted(let response):
      return try response.body.json
    case .code402(let response):
      throw Self.error(try response.body.json)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unprocessableContent(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    case .badRequest, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }

  /// Only a goal typed and not confirmed: a goal or the day continues on its own screens.
  func resume(token: String) async throws -> OnboardingResume {
    let output = try await clients.perform(token: token) { client in
      try await client.getOnboardingResume()
    }

    switch output {
    case .ok(let response):
      return try PracticeJSON.recode(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func understanding(id: String, token: String) async throws -> OnboardingDraft {
    let output = try await clients.perform(token: token) { client in
      try await client.getGoalUnderstanding(path: .init(understandingId: id))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .notFound:
      throw APIError.notFound
    case .unauthorized:
      throw APIError.unauthorized
    case .badRequest, .internalServerError, .undocumented:
      throw APIError.unavailable
    }
  }

  func readAgain(id: String, token: String) async throws -> OnboardingDraft {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalUnderstandingGeneration(path: .init(understandingId: id))
    }

    switch output {
    case .accepted(let response):
      return try response.body.json
    case .ok(let response):
      return try response.body.json
    case .code402(let response):
      throw Self.error(try response.body.json)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Saves one fix on "Here's what we understood"; the server recomputes what depends on it.
  func revise(
    id: String,
    edit: Components.Schemas.OnboardingDraftEdit,
    token: String
  ) async throws -> OnboardingDraft {
    // Every edit sends a value; the generated client leaves out a nil one.
    let output = try await clients.perform(token: token, sendingNull: ["value"]) { client in
      try await client.reviseGoalUnderstanding(
        path: .init(understandingId: id), body: .json(edit))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  func createGoals(
    _ input: Components.Schemas.GoalCreateInput,
    token: String
  ) async throws -> Components.Schemas.GoalCreateResponse {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoals(body: .json(input))
    }

    switch output {
    case .created(let response):
      return try response.body.json
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func onboarding(goalID: String, token: String) async throws -> GoalOnboarding {
    let output = try await clients.perform(token: token) { client in
      try await client.getOnboarding(path: .init(goalId: goalID))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .notFound:
      throw APIError.notFound
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func answer(
    _ answer: OnboardingAnswer,
    goalID: String,
    token: String
  ) async throws -> GoalOnboarding {
    let output = try await clients.perform(token: token) { client in
      try await client.answerOnboardingQuestion(path: .init(goalId: goalID), body: .json(answer))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .unprocessableContent(let response):
      let refusal: DayTooShortBody = try PracticeJSON.recode(try response.body.json)

      guard refusal.error.code == "DAY_TOO_SHORT", let details = refusal.error.details else {
        throw OnboardingError.refused
      }

      throw OnboardingError.dayTooShort(minutes: details.minutes, goals: details.goals)
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    case .undocumented(statusCode: 409, _):
      throw OnboardingError.refused
    default:
      throw APIError.unavailable
    }
  }

  /// The goal's first day as Today will show it; nil while its plan isn't ready to show.
  func revealToday(goalID: String, token: String) async throws -> PlanRevealRead? {
    let output = try await clients.perform(token: token) { client in
      try await client.getPlanRevealToday(
        path: .init(goalId: goalID), query: .init(timeZone: TimeZone.current.identifier))
    }

    switch output {
    case .ok(let response):
      return try StudyJSON.recode(try response.body.json, as: PlanRevealRead.self)
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound, .conflict:
      return nil
    default:
      throw APIError.unavailable
    }
  }

  func markPlanRevealed(goalID: String, token: String) async throws {
    let output = try await clients.perform(token: token) { client in
      try await client.markPlanRevealed(path: .init(goalId: goalID))
    }

    switch output {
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

  func writeGoal(goalID: String, token: String) async throws -> String {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalGeneration(path: .init(goalId: goalID))
    }

    switch output {
    case .accepted(let response):
      return try response.body.json.generationId
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func archive(goalID: String, token: String) async throws {
    let output = try await clients.perform(token: token) { client in
      try await client.updateGoal(
        path: .init(goalId: goalID), body: .json(.init(status: .archived)))
    }

    switch output {
    case .ok:
      return
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func joinInstrumentWaitlist(instrument: String, token: String?) async throws -> WaitlistOutcome {
    let output = try await clients.perform(token: token) { client in
      try await client.joinInstrumentWaitlist(
        body: .json(.init(instrument: instrument, language: Self.language)))
    }

    switch output {
    case .ok:
      return .joined
    case .unauthorized, .forbidden:
      return .signInRequired
    default:
      throw APIError.unavailable
    }
  }

  func placement(goalID: String, token: String) async throws -> GoalPlacement {
    let output = try await clients.perform(token: token) { client in
      try await client.getGoalPlacement(
        path: .init(goalId: goalID), query: .init(timeZone: TimeZone.current.identifier))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func answerPlacement(
    _ input: Components.Schemas.PlacementAnswerInput,
    goalID: String,
    token: String
  ) async throws -> Components.Schemas.PlacementAnswerResult {
    let output = try await clients.perform(token: token) { client in
      try await client.createPlacementAnswer(path: .init(goalId: goalID), body: .json(input))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Opens an exam goal's next Focus test sitting; asked again, it answers with the one open.
  func startPlacementSitting(goalID: String, token: String) async throws -> GoalPlacement {
    let output = try await clients.perform(token: token) { client in
      try await client.createPlacementSitting(
        path: .init(goalId: goalID), body: .json(.init(timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Ends placement: what was answered sets where each phase starts, or every phase starts at its
  /// beginning. An exam goal's answer is its Focus test as it stands after it.
  func completePlacement(goalID: String, fromScratch: Bool, token: String) async throws
    -> FocusTest?
  {
    let output = try await clients.perform(token: token) { client in
      try await client.completeGoalPlacement(
        path: .init(goalId: goalID),
        body: .json(.init(fromScratch: fromScratch, timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.focusTest.map { try PracticeJSON.recode($0) }
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func timeAdvice(
    goalID: String, week: ScheduleWeek, dailyMinutes: Int, aim: String?, token: String
  ) async throws -> TimeAdvice {
    let input = try PracticeJSON.recode(
      ScheduleWeekInput(week: week, dailyMinutes: dailyMinutes, aim: aim),
      as: Components.Schemas.PlanTimeAdviceInput.self)
    let output = try await clients.perform(token: token) { client in
      try await client.getPlanTimeAdvice(path: .init(goalId: goalID), body: .json(input))
    }

    switch output {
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

  func timeToCover(goalID: String, week: ScheduleWeek, token: String) async throws -> TimeToCover {
    let input = try PracticeJSON.recode(
      ScheduleWeekInput(week: week, dailyMinutes: nil),
      as: Components.Schemas.PlanTimeToCoverInput.self)
    let output = try await clients.perform(token: token) { client in
      try await client.findPlanTimeToCover(path: .init(goalId: goalID), body: .json(input))
    }

    switch output {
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

  func attach(_ material: MaterialInput, token: String) async throws -> AttachedSource {
    let input = try PracticeJSON.recode(material, as: Components.Schemas.CreateUploadRequest.self)
    let output = try await clients.perform(token: token) { client in
      try await client.createUpload(body: .json(input))
    }

    switch output {
    case .created(let response):
      return try PracticeJSON.recode(try response.body.json.source)
    case .code402(let response):
      throw Self.error(try response.body.json)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unprocessableContent:
      throw OnboardingError.unsupported
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// A file goes straight to Blob storage, which the API signs (once the plan's uploads allow
  /// it), since requests to the API are capped at 4.5 MB; then it's saved like pasted text. The
  /// storage request is Vercel Blob's presigned upload, as its browser client sends it.
  func upload(file: URL, pathname: String, token: String) async throws {
    let request = try PracticeJSON.recode(
      BlobPresignRequest(payload: .init(pathname: pathname)),
      as: Components.Schemas.UploadTokenRequest.self)
    // The route requires `clientPayload`, which the generated client would leave out as nil.
    let output = try await clients.perform(token: token, sendingNull: ["payload.clientPayload"]) {
      client in
      try await client.createUploadToken(body: .json(request))
    }

    let presigned: Components.Schemas.UploadToken.PresignedUrlPayloadPayload
    switch output {
    case .ok(let response):
      presigned = try response.body.json.presignedUrlPayload
    case .code402(let response):
      throw Self.error(try response.body.json)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }

    try await BlobUpload.put(
      file: file, pathname: pathname, delegationToken: presigned.delegationToken,
      signature: presigned.signature, params: presigned.params.additionalProperties)
  }

  /// Where reading an attached source stands.
  func readStatus(sourceID: String, token: String) async throws -> SourceReadStatus {
    let output = try await clients.perform(token: token) { client in
      try await client.getSource(path: .init(sourceId: sourceID))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.readStatus
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  func askMaterial(question: String, sourceIDs: [String], token: String) async throws
    -> MaterialAnswer
  {
    let output = try await clients.perform(token: token) { client in
      try await client.askMaterialQuestion(
        body: .json(.init(language: Self.language, question: question, sourceIds: sourceIDs)))
    }

    switch output {
    case .ok(let response):
      return try PracticeJSON.recode(try response.body.json)
    case .code402(let response):
      throw Self.error(try response.body.json)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .conflict:
      throw OnboardingError.materialReading
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Joins the run already writing the questions; nil when they're written.
  func prepareLevelTest(goalID: String, token: String) async throws -> String? {
    let output = try await clients.perform(token: token) { client in
      try await client.createLanguageLevelTestGeneration(path: .init(goalId: goalID))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.generationId
    case .accepted(let response):
      return try response.body.json.generationId
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  func answerLevelTest(
    _ input: Components.Schemas.LanguageLevelTestAnswerInput,
    goalID: String,
    token: String
  ) async throws -> LevelTest {
    let output = try await clients.perform(token: token) { client in
      try await client.answerLanguageLevelTest(path: .init(goalId: goalID), body: .json(input))
    }

    switch output {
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

  func prepareLessons(goalID: String, token: String) async throws {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalLessonPreparation(path: .init(goalId: goalID))
    }

    switch output {
    case .accepted:
      return
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// A nil level asks for a quick test. The learner's goal already on the course starts nothing new.
  func startCourse(
    courseID: String,
    chapterID: String?,
    level: String?,
    language: String,
    token: String
  ) async throws -> String {
    var body: [String: Any] = ["language": language, "timeZone": TimeZone.current.identifier]

    // A chapter's start doesn't ask the level: the plan starts at that chapter.
    if let chapterID {
      body["chapterId"] = chapterID
    } else {
      body["level"] = level ?? NSNull()
    }
    let input = try JSONDecoder().decode(
      Components.Schemas.CourseGoalStartInput.self,
      from: JSONSerialization.data(withJSONObject: body))
    let output = try await clients.perform(token: token) { client in
      try await client.startCourseGoal(path: .init(courseId: courseID), body: .json(input))
    }

    switch output {
    case .created(let response):
      return try response.body.json.id
    case .ok(let response):
      return try response.body.json.id
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  /// Never its owner's progress.
  func planLink(id: String, token: String?) async throws -> Components.Schemas.PlanLink {
    let output = try await clients.perform(token: token) { client in
      try await client.getPlanLink(path: .init(planId: id))
    }

    switch output {
    case .ok(let response):
      return try response.body.json
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  func startFromPlanLink(
    id: String,
    dailyMinutes: Int,
    token: String
  ) async throws -> (goalID: String, isNew: Bool) {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalFromPlanLink(
        path: .init(planId: id),
        body: .json(.init(dailyMinutes: dailyMinutes, timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .created(let response):
      return (try response.body.json.id, true)
    case .ok(let response):
      return (try response.body.json.id, false)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      throw Self.error(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  static var language: String {
    Bundle.main.preferredLocalizations.first.map { String($0.prefix(2)) } ?? "en"
  }

  /// A refusal without a product code is a plain failure.
  static func error(_ payload: Components.Schemas._Error) -> OnboardingError {
    switch payload.error.code {
    case "SIGN_UP_REQUIRED":
      return .signUpRequired
    case "SLOW_DOWN":
      return .slowDown
    case "USAGE_LIMIT_REACHED":
      return limit(from: payload.error.details, nested: true).map(OnboardingError.limit)
        ?? .failed(.unavailable)
    case "GOAL_LIMIT_REACHED":
      return limit(from: payload.error.details, nested: false).map(OnboardingError.goalLimit)
        ?? .failed(.unavailable)
    case "MATERIAL_UNAVAILABLE":
      return sourceIDs(from: payload.error.details).map(OnboardingError.materialUnavailable)
        ?? .failed(.unavailable)
    default:
      return .failed(.unavailable)
    }
  }

  private static func sourceIDs(from details: OpenAPIValueContainer?) -> [String]? {
    struct Details: Decodable {
      let sourceIds: [String]
    }

    guard let details, let data = try? JSONEncoder().encode(details) else {
      return nil
    }

    return try? JSONDecoder().decode(Details.self, from: data).sourceIds
  }

  /// Under `details.limit` for usage, as `details` itself for goals.
  private static func limit(from details: OpenAPIValueContainer?, nested: Bool) -> OnboardingLimit?
  {
    struct Details: Decodable {
      let limit: OnboardingLimit
    }

    guard let details, let data = try? JSONEncoder().encode(details),
      var limit = nested
        ? try? JSONDecoder().decode(Details.self, from: data).limit
        : try? JSONDecoder().decode(OnboardingLimit.self, from: data)
    else {
      return nil
    }

    // Read as this device received it, as every refusal is.
    limit.availableAt = Date(opening: limit.availableAt, receivedAt: .now)?.ISO8601Format()
    return limit
  }
}
