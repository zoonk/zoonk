import Foundation
import OpenAPIRuntime
import UniformTypeIdentifiers

typealias StartMaterial = Components.Schemas.StartMaterial
typealias OnboardingDraft = Components.Schemas.PathOnboardingDraft
typealias OnboardingDraftSource = Components.Schemas.OnboardingDraftSource
typealias GoalOnboarding = Components.Schemas.PathOnboarding

extension GoalOnboarding {
  /// Without the questions added after this version: it has no screen for one, and an empty one would
  /// hold the learner there. A required one stays unanswered, so the API still asks it where it's
  /// known.
  fileprivate var known: GoalOnboarding {
    var known = self
    known.decidesWhatFollows.removeAll { $0 == .unrecognized }
    known.required.removeAll { $0 == .unrecognized }
    known.steps.removeAll { $0 == .unrecognized }
    return known
  }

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

  /// A plan is revealed once: with nothing left to ask, its goal lives on Learn. A question the
  /// server still asks, such as a shared plan's country, keeps setup open, as on main.
  func livesOnToday(tailor: Bool) -> Bool {
    planRevealed && (steps.first ?? .plan) == .plan && !tailor
  }
}
typealias OnboardingAnswer = Components.Schemas.PathOnboardingAnswerInput
typealias GoalPlacement = Components.Schemas.Placement

/// Only product refusals; transport and session failures are `APIError`s.
enum OnboardingError: Error, Equatable, Sendable {
  /// Reading words hit a cap: small AI calls, or a guest's one goal (`USAGE_LIMIT_REACHED`).
  case limit(OnboardingLimit)
  /// Creating a goal hit the plan's goal limit (`GOAL_LIMIT_REACHED`).
  case goalLimit(OnboardingLimit)
  /// A guest once the day's AI budget all guests share is spent (`SIGN_UP_REQUIRED`).
  case signUpRequired
  /// A guest's file past what they can add without an account, one page, a short text or 5 MB
  /// (`SIGN_UP_REQUIRED` with `details.bound`). It's refused whole, never cut; `title` names the
  /// file once the app knows it.
  case guestMaterialBound(GuestMaterialBound, title: String? = nil)
  /// Too many new goals at once (`SLOW_DOWN`).
  case slowDown
  case unsupported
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

  /// The limit that refused it, for the notice every limit shares.
  var helpLimit: HelpLimit? {
    switch self {
    case .limit(let limit): limit.help
    case .signUpRequired: .signUpRequired
    default: nil
    }
  }

  /// The server's own answer, as opposed to a request that may or may not have reached it.
  var isAnswer: Bool {
    if case .failed = self {
      return false
    }

    return true
  }
}

typealias SourceReadStatus = Components.Schemas.SourceReadStatus

/// Main's `AttachBound`: what a guest's refused file is past.
enum GuestMaterialBound: String, Equatable, Sendable {
  case pages
  case characters
  case size

  /// Core's `GUEST_MAX_UPLOAD_BYTES`: a guest's bigger file is refused before it's sent.
  static let maxUploadBytes = 5 * 1024 * 1024

  /// A guest's file past 5 MB is refused here, as main's is, before it's sent.
  nonisolated static func checkSize(of file: URL, isGuest: Bool) throws {
    let size = (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0

    if isGuest, size > maxUploadBytes {
      throw OnboardingError.guestMaterialBound(.size, title: file.lastPathComponent)
    }
  }
}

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
  let language: String
  var text: String?
  var url: String?
  var pathname: String?
  var fileName: String?
  var title: String?

  /// Named as its chip is, so the added source and a draft opened again keep that name.
  static func text(_ text: String, language: String? = nil) -> MaterialInput {
    let title = PastedMaterial.title(of: text)
    return MaterialInput(
      kind: "text", language: language ?? OnboardingAPI.language, text: text,
      title: title.isEmpty ? nil : title)
  }

  static func link(_ url: String, language: String? = nil) -> MaterialInput {
    MaterialInput(kind: "link", language: language ?? OnboardingAPI.language, url: url)
  }

  static func file(_ pathname: String, fileName: String, language: String? = nil) -> MaterialInput {
    MaterialInput(
      kind: "file", language: language ?? OnboardingAPI.language, pathname: pathname,
      fileName: fileName)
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
    let sketch: Components.Schemas.SketchUpload?
    let forPage: Bool
    let multipart = false

    private enum CodingKeys: String, CodingKey {
      case pathname, clientPayload, multipart, sketch, purpose
    }

    func encode(to encoder: any Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)
      try container.encode(pathname, forKey: .pathname)
      try container.encodeNil(forKey: .clientPayload)
      try container.encodeIfPresent(sketch, forKey: .sketch)
      if forPage { try container.encode("page", forKey: .purpose) }
      try container.encode(multipart, forKey: .multipart)
    }
  }

  let type = "blob.generate-presigned-url"
  let payload: Payload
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
    /// The last reads failed. Retry checks the bank again.
    var audioUnconfirmed = false

    private enum CodingKeys: String, CodingKey {
      case id, options, passage, question, skill, audio, audioPending
    }
  }

  struct Next: Decodable, Equatable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case question
      /// A question at the level the answers propose, where every right option is picked.
      case confirmation
      case done
    }

    let kind: Kind
    let question: Question?

    var isQuestion: Bool { kind != .done }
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

struct OnboardingAPI: Sendable {
  let clients: APIClientFactory
  /// Starting a goal from a course or a shared plan is a step, which can finish its mission.
  var moments: MissionMomentInbox?

  func startMaterial(token: String) async throws -> StartMaterial {
    let response = try await clients.perform(token: token) { client in
      try await client.getStartMaterial()
    }

    switch response {
    case .ok(let saved): return try saved.body.json
    case .unauthorized: throw APIError.unauthorized
    default: throw APIError.unavailable
    }
  }

  func saveStartMaterial(sourceIDs: [String], revision: String?, token: String) async throws
    -> StartMaterial
  {
    let response = try await clients.perform(token: token, sendingNull: ["revision"]) { client in
      try await client.saveStartMaterial(
        body: .json(.init(revision: revision, sourceIds: sourceIDs)))
    }

    switch response {
    case .ok(let saved): return try saved.body.json
    case .unauthorized: throw APIError.unauthorized
    default: throw APIError.unavailable
    }
  }

  func understand(
    goal: String, material: SentMaterial, replacing: Components.Schemas.SetupReplacement?,
    answering: Components.Schemas.GoalClarificationAnswer?, token: String
  ) async throws
    -> OnboardingDraft
  {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalUnderstanding(
        body: .json(
          .init(
            answering: answering.map { .init(value1: $0) },
            answersFrom: material.answersFrom,
            goal: goal,
            language: Self.language,
            materialIntent: material.intent,
            replacing: replacing.map { .init(value1: $0) },
            sourceIds: material.sourceIDs,
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .conflict:
      throw OnboardingError.refused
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

  func releaseConfirmedSetup(draftID: String, goalIDs: [String], token: String) async throws {
    let output = try await clients.perform(token: token) { client in
      try await client.releaseConfirmedSetup(
        path: .init(understandingId: draftID), body: .json(.init(goalIds: goalIDs)))
    }

    switch output {
    case .noContent:
      return
    case .conflict:
      throw OnboardingError.refused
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
    edit: Components.Schemas.PathOnboardingDraftEdit,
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
    _ input: Components.Schemas.PathGoalCreateInput,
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

  /// `tailor` lists every setup step still ahead, also once lesson 1 was started.
  func onboarding(goalID: String, tailor: Bool = false, token: String) async throws
    -> GoalOnboarding
  {
    let output = try await clients.perform(token: token) { client in
      try await client.getOnboarding(
        path: .init(goalId: goalID), query: .init(tailor: tailor ? ._true : nil))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.known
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
    tailor: Bool = false,
    token: String
  ) async throws -> GoalOnboarding {
    let output = try await clients.perform(token: token) { client in
      try await client.answerOnboardingQuestion(
        path: .init(goalId: goalID), query: .init(tailor: tailor ? ._true : nil),
        body: .json(answer))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.known
    case .code402(let response):
      throw Self.error(try response.body.json)
    case .forbidden(let response):
      throw Self.error(try response.body.json)
    case .tooManyRequests(let response):
      let refusal = Self.error(try response.body.json)
      // After a short break the same answer can go out again; a used-up day refuses it.
      throw refusal.helpLimit == nil ? OnboardingError.failed(.unavailable) : refusal
    case .unprocessableContent:
      throw OnboardingError.refused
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

  /// What the goal's plan opens on; nil while its plan isn't ready to show.
  func goalNext(goalID: String, token: String) async throws -> GoalNext? {
    let output = try await clients.perform(token: token) { client in
      try await client.getGoalNext(
        path: .init(goalId: goalID), query: .init(timeZone: TimeZone.current.identifier))
    }

    switch output {
    case .ok(let response):
      return try GoalNext(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound, .conflict:
      return nil
    default:
      throw APIError.unavailable
    }
  }

  /// "See your plan" is done on this press: the missions it finished come back.
  func markPlanRevealed(goalID: String, token: String) async throws -> OnboardingMissions? {
    let output = try await clients.perform(token: token) { client in
      try await client.markPlanRevealed(path: .init(goalId: goalID))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.onboardingMissions.flatMap { OnboardingMissions($0.value1) }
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

  func placement(goalID: String, token: String) async throws -> GoalPlacement {
    let output = try await clients.perform(token: token) { client in
      try await client.getGoalPlacement(path: .init(goalId: goalID))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.askable()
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
      let answered = try response.body.json
      _ = try answered.placement.askable()
      return answered
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Opens an exam goal's next Focus test sitting; asked again, it answers with the one open.
  func startPlacementSitting(goalID: String, length: FocusTest.Length?, token: String) async throws
    -> GoalPlacement
  {
    let output = try await clients.perform(token: token) { client in
      try await client.createPlacementSitting(
        path: .init(goalId: goalID),
        body: .json(
          .init(
            length: length.map { .init(value1: $0 == .quick ? .quick : .wholeCourse) },
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.askable()
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Ends placement: what was answered sets where each phase starts, or every phase starts at its
  /// beginning. An exam goal's answer is its Focus test as it stands after it.
  func completePlacement(
    goalID: String, fromScratch: Bool, sitting: FocusTest.Sitting?, token: String
  ) async throws
    -> (focusTest: FocusTest?, missions: OnboardingMissions?)
  {
    let output = try await clients.perform(token: token) { client in
      try await client.completeGoalPlacement(
        path: .init(goalId: goalID),
        body: .json(
          .init(
            attemptId: sitting?.id, answered: sitting?.answered ?? 0, fromScratch: fromScratch,
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok(let response):
      let completion = try response.body.json
      return (
        try completion.focusTest.map { try PracticeJSON.recode($0) },
        completion.onboardingMissions.flatMap { OnboardingMissions($0.value1) }
      )
    case .unauthorized:
      throw APIError.unauthorized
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

  /// What the uploads route reads.
  static let uploadTypes: [UTType] = [
    .pdf, .plainText, .commaSeparatedText, .jpeg, .png, .webP,
    UTType("org.openxmlformats.wordprocessingml.document"),
    UTType("org.openxmlformats.presentationml.presentation"),
    UTType(filenameExtension: "md"),
  ].compactMap { $0 }

  private static let maxUploadBytes = 20 * 1024 * 1024

  /// A file goes straight to Blob storage, which the API signs (once the plan's uploads allow
  /// it), since requests to the API are capped at 4.5 MB; then it's saved like pasted text. The
  /// storage request is Vercel Blob's presigned upload, as its browser client sends it.
  func upload(
    file: URL, pathname: String, token: String, sketch: Components.Schemas.SketchUpload? = nil,
    forPage: Bool = false
  ) async throws {
    let size = (try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0

    if size > Self.maxUploadBytes {
      throw OnboardingError.unsupported
    }

    if let type = UTType(filenameExtension: file.pathExtension), !Self.uploadTypes.contains(type) {
      throw OnboardingError.unsupported
    }

    let presigned = try await presign(
      pathname: pathname, sketch: sketch, token: token, forPage: forPage)

    try await BlobUpload.put(
      file: file, pathname: pathname, delegationToken: presigned.delegationToken,
      signature: presigned.signature, params: presigned.params.additionalProperties)
  }

  func presign(
    pathname: String, sketch: Components.Schemas.SketchUpload?, token: String, forPage: Bool = false
  )
    async throws -> Components.Schemas.UploadToken.PresignedUrlPayloadPayload
  {
    let request = try PracticeJSON.recode(
      BlobPresignRequest(payload: .init(pathname: pathname, sketch: sketch, forPage: forPage)),
      as: Components.Schemas.UploadTokenRequest.self)
    // The route requires `clientPayload`, which the generated client would leave out as nil.
    let output = try await clients.perform(token: token, sendingNull: ["payload.clientPayload"]) {
      client in
      try await client.createUploadToken(body: .json(request))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.presignedUrlPayload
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

  /// A nil level asks for a quick test. The learner's goal already on the course starts nothing new.
  func startCourse(
    courseID: String,
    chapterID: String?,
    job: String?,
    level: String?,
    language: String,
    token: String
  ) async throws -> String {
    var body: [String: Any] = ["language": language, "timeZone": TimeZone.current.identifier]

    if let job {
      body["job"] = job
    }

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
      let started = try response.body.json
      await moments?.hear(started.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
      return started.goal.id
    case .ok(let response):
      return try response.body.json.goal.id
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

  func startFromPlanLink(id: String, title: String?, token: String) async throws -> (
    goalID: String, isNew: Bool
  ) {
    let output = try await clients.perform(token: token) { client in
      try await client.createGoalFromPlanLink(
        path: .init(planId: id),
        body: .json(
          .init(
            value1: .init(
              timeZone: TimeZone.current.identifier, language: Self.language, title: title))))
    }

    switch output {
    case .created(let response):
      let started = try response.body.json
      await moments?.hear(started.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
      return (started.goal.id, true)
    case .ok(let response):
      return (try response.body.json.goal.id, false)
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
      return bound(payload.error.details).map { .guestMaterialBound($0) } ?? .signUpRequired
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

  /// A bound this build doesn't know reads as too much text, so the file still shows refused.
  private static func bound(_ details: OpenAPIValueContainer?) -> GuestMaterialBound? {
    let details = details?.value as? [String: (any Sendable)?]

    guard let bound = details?["bound"] ?? nil else {
      return nil
    }

    return (bound as? String).flatMap(GuestMaterialBound.init(rawValue:)) ?? .characters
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
