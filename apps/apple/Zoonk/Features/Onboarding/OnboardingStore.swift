import Foundation
import Observation

/// Generation runs start only from these calls, which a learner's tap makes.
@MainActor
@Observable
final class OnboardingStore {
  private(set) var sentGoal: SentGoal?
  let resume: Resource<OnboardingResume>
  /// What each goal run's stream said of its deck: ready (its id), or nil once the run ended its
  /// deck step without one. A ready onboarding read wins; a writing one may be older.

  @ObservationIgnored private let api: OnboardingAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let clients: APIClientFactory
  @ObservationIgnored private let session: SessionStore
  @ObservationIgnored private var drafts: [String: Resource<OnboardingDraft>] = [:]
  @ObservationIgnored private var onboardings: [String: Resource<GoalOnboarding>] = [:]
  @ObservationIgnored private var planLinks: [String: Resource<Components.Schemas.PlanLink>] = [:]
  @ObservationIgnored private var revealNexts: [String: Resource<GoalNext>] = [:]
  @ObservationIgnored private var clockOffsets: [String: TimeInterval] = [:]
  /// What the learner answered or finished, which saves even when they leave while it's on its way.
  @ObservationIgnored private let saves: LearnerSaves

  init(
    clients: APIClientFactory, cache: AppCache, session: SessionStore,
    moments: MissionMomentInbox? = nil
  ) {
    let api = OnboardingAPI(clients: clients, moments: moments)
    self.api = api
    self.cache = cache
    self.clients = clients
    self.session = session
    saves = LearnerSaves(cache: cache)
    resume = cache.resource(
      audience: .signedIn, domains: [.goals], isEmpty: { $0.draft == nil && $0.goalID == nil },
      fetch: { session in
        guard let session else {
          return nil
        }

        return try await api.resume(token: session.bearerToken)
      })
  }

  func startMaterial() -> StartMaterialDraft {
    StartMaterialDraft(cache: cache, api: api)
  }

  func send(_ goal: SentGoal) {
    sentGoal = goal
  }

  func takeSentGoal() -> SentGoal? {
    defer { sentGoal = nil }
    return sentGoal
  }

  /// So the write that follows has a session to belong to.
  private func ensureSession() async throws {
    guard await session.continueAsGuest() else {
      throw OnboardingError.failed(.unauthorized)
    }
  }

  /// The new draft's id, once its card has been read, so the card opens on it. `answering` answers
  /// a draft's question: the server reads that draft's words and material again with the answer.
  func understand(
    goal: String, material: SentMaterial, replacing: Components.Schemas.SetupReplacement? = nil,
    answering: Components.Schemas.GoalClarificationAnswer? = nil
  ) async throws -> String {
    try await ensureSession()
    let created = try await cache.onboardingWrite(
      invalidating: replacing == nil ? [] : [.goals, .learningProfile]
    ) { [api] identity in
      try await api.understand(
        goal: goal, material: material, replacing: replacing, answering: answering,
        token: identity.bearerToken)
    }

    resume.invalidate()
    await draft(id: created.id).load()
    return created.id
  }

  /// A goal typed and not confirmed yet. Its room for goals changes when the learner's goals or
  /// plan do, and with the account a guest signs up for. Reading it starts nothing.
  func draft(id: String) -> Resource<OnboardingDraft> {
    if let resource = drafts[id] {
      return resource
    }

    let resource: Resource<OnboardingDraft> = cache.resource(
      audience: .signedIn, domains: [.goals, .userSubscription]
    ) { [api] session in
      guard let session else {
        return nil
      }

      return try await api.understanding(id: id, token: session.bearerToken)
    }

    drafts[id] = resource
    return resource
  }

  func readAgain(id: String) async throws {
    let shown = draft(id: id).revision
    let restarted = try await cache.onboardingWrite { [api] identity in
      try await api.readAgain(id: id, token: identity.bearerToken)
    }

    show(restarted, since: shown)
  }

  /// A save that fails may still have landed, so the card reads its draft again.
  func revise(
    draftID: String,
    field: UnderstoodField,
    goal: Int,
    value: String?
  ) async throws {
    let edit: [String: Any] = [
      "field": field.rawValue, "goal": goal, "value": value.map { $0 as Any } ?? NSNull(),
    ]

    let draftEdit = try JSONDecoder().decode(
      Components.Schemas.PathOnboardingDraftEdit.self,
      from: JSONSerialization.data(withJSONObject: edit))

    let card = draft(id: draftID)
    let shown = card.revision

    do {
      let revised = try await cache.onboardingWrite { [api] identity in
        try await api.revise(id: draftID, edit: draftEdit, token: identity.bearerToken)
      }

      show(revised, since: shown)
    } catch let failure as OnboardingError {
      card.invalidate()
      throw failure
    }
  }

  /// The answer holds the learner's change, but a read that landed, or was owed, while the write ran
  /// may have a newer room for goals, so the card then reads its draft again.
  private func show(_ written: OnboardingDraft, since revision: Int) {
    let card = draft(id: written.id)
    let isOutdated = card.revision != revision || card.isInvalidated
    card.update { _ in written }

    if isOutdated {
      card.invalidate()
    }
  }

  /// A run's clock offset as its first connection measured it: a later connection, or a wait drawn
  /// again, never moves when the run began, so a wait's time ends when it first said.
  func clockOffset(run: String, measured: TimeInterval?) -> TimeInterval? {
    if let pinned = clockOffsets[run] {
      return pinned
    }

    clockOffsets[run] = measured
    return measured
  }

  func events(generationID: String, namespace: String? = nil) -> AsyncThrowingStream<
    GenerationEvent, Error
  > {
    clients.generationEvents(
      id: generationID, token: session.authenticatedSession?.bearerToken, namespace: namespace)
  }

  struct CreatedGoals: Equatable, Sendable {
    let first: String
    let ids: [String]
    /// The main goal's lesson 1 as just saved: `ready` when the Library had it written.
    var firstLesson: Components.Schemas.OnboardingFirstLesson?
    /// The onboarding missions after the goal was made, naming those it finished.
    var missions: OnboardingMissions?
  }

  /// In the draft's `timeZone`, which counted the learner's today for the card's dates.
  /// `questionsLater`: the learner goes to lesson 1 before the questions that shape the plan.
  func createGoals(
    _ goals: [Components.Schemas.PathGoalDraftOutput],
    from draftID: String,
    timeZone: String,
    questionsLater: Bool = false
  ) async throws -> CreatedGoals {
    try await create(
      from: draftID,
      .init(
        goals: try goals.map { try PracticeJSON.recode($0) },
        questionsLater: questionsLater ? true : nil, timeZone: timeZone))
  }

  /// `pausing` pauses that goal in the same write; a start the server refuses pauses nothing.
  func startWaitingGoal(_ goal: LearnerWaitingGoal, pausing pausedGoalID: String? = nil)
    async throws -> CreatedGoals
  {
    var input: Components.Schemas.PathGoalCreateInput = try PracticeJSON.recode(goal.input)
    input.timeZone = TimeZone.current.identifier
    input.pauseGoalId = pausedGoalID
    return try await create(input, alsoInvalidating: pausedGoalID == nil ? [] : [.learnerModel])
  }

  func createExplanation(draft: OnboardingDraft, question: String) async throws -> CreatedGoals {
    try await create(
      from: draft.id,
      .init(
        goals: [
          try Self.goalDraft([
            "details": ["onboardingId": draft.id, "question": draft.prompt],
            "kind": "explain",
            "language": OnboardingAPI.language,
            "prompt": draft.prompt,
            "title": question,
          ])
        ],
        timeZone: TimeZone.current.identifier)
    )
  }

  func createMusicianship(draft: OnboardingDraft, instrument: String) async throws -> CreatedGoals {
    try await create(
      from: draft.id,
      .init(
        goals: [
          try Self.goalDraft([
            "details": [
              "instrument": instrument, "onboardingId": draft.id,
              "subject": String(
                localized: LocalizedStringResource(
                  "musicianship", table: "Onboarding",
                  comment: "The subject of a musicianship goal, mid-sentence")),
            ],
            "kind": "learn",
            "language": OnboardingAPI.language,
            "prompt": draft.prompt,
            "title": String(
              localized: LocalizedStringResource(
                "Musicianship for \(instrument)", table: "Onboarding",
                comment: "Title of the goal that teaches musicianship for an instrument")),
          ])
        ],
        timeZone: TimeZone.current.identifier)
    )
  }

  /// A goal to play one we teach, picked where the learner asked for one we don't.
  func createInstrument(draft: OnboardingDraft, instrument: InstrumentChoice) async throws
    -> CreatedGoals
  {
    try await create(
      from: draft.id,
      .init(
        goals: [
          try Self.goalDraft([
            "details": ["onboardingId": draft.id, "subject": instrument.name],
            "instrument": instrument.id.rawValue,
            "kind": "learn",
            "language": OnboardingAPI.language,
            "prompt": draft.prompt,
            "title": instrument.name,
          ])
        ],
        timeZone: TimeZone.current.identifier)
    )
  }

  func joinInstrumentWaitlist(instrument: String) async throws -> WaitlistOutcome {
    try await cache.onboardingWrite { [api] identity in
      try await api.joinInstrumentWaitlist(instrument: instrument, token: identity.bearerToken)
    }
  }

  /// `tailor`: every setup step still ahead, also once lesson 1 was started.
  func onboarding(goalID: String, tailor: Bool = false) -> Resource<GoalOnboarding> {
    let key = tailor ? "\(goalID)?tailor" : goalID

    if let resource = onboardings[key] {
      return resource
    }

    // Read again each time setup opens: Settings › About you and the Memory switch change which
    // questions it asks, and this flow's own answers carry the new value in their response.
    let resource: Resource<GoalOnboarding> = cache.resource(audience: .signedIn, maxAge: .zero) {
      [api] session in
      guard let session else {
        return nil
      }

      return try await api.onboarding(goalID: goalID, tailor: tailor, token: session.bearerToken)
    }

    onboardings[key] = resource
    return resource
  }

  /// Main's `useFirstLesson` poll: reads the goal now and every few seconds until `isDone` says so.
  /// False once three reads in a row failed or ten minutes passed: the wait shows a lost connection,
  /// and its Reconnect polls again without starting the run over.
  func followFirstLesson(
    goalID: String, tailor: Bool = false, every interval: Duration = .seconds(3),
    until isDone: (GoalOnboarding?) -> Bool
  ) async -> Bool {
    let resource = onboarding(goalID: goalID, tailor: tailor)
    let startedAt = ContinuousClock.now
    var failures = 0

    while !Task.isCancelled {
      await resource.refresh()
      failures = resource.lastReadFailed ? failures + 1 : 0

      if failures >= 3 || ContinuousClock.now - startedAt >= .seconds(600) {
        return false
      }

      if failures == 0, isDone(resource.value) {
        return true
      }

      do { try await Task.sleep(for: interval) } catch { return true }
    }

    return true
  }

  /// About you answers also change memory and what the learner model reads.
  /// `tailor` sends the answer from the full setup, so its reply still lists the steps ahead.
  func answer(_ answer: OnboardingAnswer, goalID: String, tailor: Bool = false) async throws
    -> GoalOnboarding
  {
    let updated = try await cache.onboardingWrite(
      invalidating: [.goals, .learningProfile, .memory, .learnerModel]
    ) {
      [api] identity in
      try await api.answer(answer, goalID: goalID, tailor: tailor, token: identity.bearerToken)
    }

    onboarding(goalID: updated.goal.id, tailor: tailor).update { _ in updated }
    return updated
  }

  /// What the reveal opens on: the goal's first set, or that its lessons are being chosen. Reading
  /// it writes nothing.
  func revealNext(goalID: String) -> Resource<GoalNext> {
    if let resource = revealNexts[goalID] {
      return resource
    }

    let resource: Resource<GoalNext> = cache.resource(
      audience: .signedIn, domains: [.goals, .learnerModel, .userProgress]
    ) { [api] session in
      guard let session else {
        return nil
      }

      return try await api.goalNext(goalID: goalID, token: session.bearerToken)
    }

    revealNexts[goalID] = resource
    return resource
  }

  /// The reveal's action: until it's saved, resume and Today bring the learner back to the plan.
  @discardableResult
  func markPlanRevealed(goalID: String) async throws -> OnboardingMissions? {
    let missions = try await cache.onboardingWrite(invalidating: [.goals, .userProgress]) {
      [api] identity in
      try await api.markPlanRevealed(goalID: goalID, token: identity.bearerToken)
    }

    onboarding(goalID: goalID).invalidate()
    return missions
  }

  func writeGoal(goalID: String) async throws -> String {
    try await cache.onboardingWrite { [api] identity in
      try await api.writeGoal(goalID: goalID, token: identity.bearerToken)
    }
  }

  func releaseConfirmedSetup(draftID: String, goalIDs: [String]) async throws {
    try await cache.onboardingWrite(invalidating: [.goals, .learningProfile]) { [api] identity in
      try await api.releaseConfirmedSetup(
        draftID: draftID, goalIDs: goalIDs, token: identity.bearerToken)
    }
  }

  func startOver(goalIDs: [String]) async throws {
    try await cache.learnerWrite(through: saves, invalidating: [.goals, .learningProfile]) {
      [api] identity in
      try await withThrowingTaskGroup { group in
        for goalID in goalIDs {
          group.addTask { try await api.archive(goalID: goalID, token: identity.bearerToken) }
        }

        try await group.waitForAll()
      }
    }
  }

  /// A new resource on each call, for the screen that opens on it to keep for one visit: the next
  /// visit never acts on this one's answer or failure.
  func openingPlacement(goalID: String) -> Resource<GoalPlacement> {
    cache.resource(audience: .signedIn) { [api] session in
      guard let session else {
        return nil
      }

      return try await api.placement(goalID: goalID, token: session.bearerToken)
    }
  }

  /// Reading it writes nothing.
  func placement(goalID: String) async throws -> GoalPlacement {
    guard let token = session.authenticatedSession?.bearerToken else {
      throw CancellationError()
    }

    return try await api.placement(goalID: goalID, token: token)
  }

  func answerPlacement(
    goalID: String,
    itemID: String,
    answer: PracticeAnswer,
    duration: Duration,
    attemptID: String? = nil
  ) async throws -> Components.Schemas.PlacementAnswerResult {
    let input = Components.Schemas.PlacementAnswerInput(
      answer: try PracticeJSON.recode(answer),
      durationMs: Int(duration.components.seconds * 1000),
      itemId: itemID,
      attemptId: attemptID,
      timeZone: TimeZone.current.identifier)

    return try await cache.learnerWrite(through: saves, invalidating: [.learnerModel]) {
      [api] identity in
      try await api.answerPlacement(input, goalID: goalID, token: identity.bearerToken)
    }
  }

  /// An exam goal's answer is its Focus test as it stands after it.
  @discardableResult
  func finishPlacement(goalID: String, fromScratch: Bool = false, sitting: FocusTest.Sitting? = nil)
    async throws -> (focusTest: FocusTest?, missions: OnboardingMissions?)
  {
    try await cache.learnerWrite(
      through: saves, invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
    ) {
      [api] identity in
      try await api.completePlacement(
        goalID: goalID, fromScratch: fromScratch, sitting: sitting, token: identity.bearerToken)
    }
  }

  /// Start or Continue the test: opens its next sitting, which turns its session questions on.
  func startPlacementSitting(goalID: String) async throws -> GoalPlacement {
    try await cache.onboardingWrite(invalidating: [.goals]) { [api] identity in
      try await api.startPlacementSitting(goalID: goalID, token: identity.bearerToken)
    }
  }

  /// A course's test: opens one of this length, or goes on with the open one.
  func startPlacementTest(goalID: String) async throws -> GoalPlacement {
    try await cache.onboardingWrite(invalidating: [.goals]) { [api] identity in
      try await api.startPlacementTest(goalID: goalID, token: identity.bearerToken)
    }
  }

  /// Finishing the test applies what it skipped to the plan.
  /// `stoppedAt`: a stop's answer count, as the learner saw it.
  func finishPlacementTest(goalID: String, attempt: PlacementAttempt, stoppedAt: Int? = nil)
    async throws -> PlacementFinishOutcome
  {
    try await cache.learnerWrite(
      through: saves, invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
    ) { [api] identity in
      try await api.finishPlacementTest(
        goalID: goalID, attemptID: attempt.id, stoppedAt: stoppedAt, token: identity.bearerToken)
    }
  }

  func startCourse(
    courseID: String, chapterID: String?, level: String?, language: String
  ) async throws -> String {
    try await ensureSession()
    return try await cache.onboardingWrite(invalidating: [.goals, .learningProfile]) {
      [api] identity in
      try await api.startCourse(
        courseID: courseID, chapterID: chapterID, level: level, language: language,
        token: identity.bearerToken)
    }
  }

  func planLink(id: String) -> Resource<Components.Schemas.PlanLink> {
    if let resource = planLinks[id] {
      return resource
    }

    let resource: Resource<Components.Schemas.PlanLink> = cache.resource(audience: .viewer) {
      [api] session in
      try await api.planLink(id: id, token: session?.bearerToken)
    }

    planLinks[id] = resource
    return resource
  }

  func startFromPlanLink(id: String, title: String?) async throws -> (goalID: String, isNew: Bool) {
    try await ensureSession()
    return try await cache.onboardingWrite(invalidating: [.goals, .learningProfile]) {
      [api] identity in
      try await api.startFromPlanLink(id: id, title: title, token: identity.bearerToken)
    }
  }

  /// Saves even if the screen leaves. Registration can spend the upload before its response is lost.
  private func addMaterial(
    _ write: @escaping @MainActor (AuthenticatedSession) async throws -> AttachedSource
  ) async throws -> AttachedSource {
    do {
      return try await Task { [cache] in
        try await cache.onboardingWrite(invalidating: [.allowance], write)
      }.value
    } catch let error as OnboardingError where !error.isAnswer {
      cache.invalidate([.allowance])
      throw error
    }
  }

  func attach(_ material: MaterialInput) async throws -> AttachedSource {
    try await addMaterial { [api] identity in
      try await api.attach(material, token: identity.bearerToken)
    }
  }

  /// The file's name stays out of its path, as on the web (`getSourceUploadPathname`): Blob's SDK
  /// can't sign a path that isn't ASCII. A new id names each file, and its extension tells Blob its
  /// type.
  func attachFile(_ file: URL, language: String? = nil) async throws
    -> AttachedSource
  {
    guard let userID = session.account?.user.id else {
      throw OnboardingError.signUpRequired
    }

    let fileName = file.lastPathComponent
    let id = UUID().uuidString.lowercased()
    let pathname = "sources/\(userID)/\(id)\(Self.uploadExtension(fileName))"

    do {
      return try await addMaterial { [api] identity in
        try await api.upload(file: file, pathname: pathname, token: identity.bearerToken)
        return try await api.attach(
          .file(pathname, fileName: fileName, language: language), token: identity.bearerToken)
      }
    } catch OnboardingError.guestMaterialBound(let bound, _) {
      // Named here, so its chip says which file it was.
      throw OnboardingError.guestMaterialBound(bound, title: fileName)
    }
  }

  static func uploadExtension(_ fileName: String) -> String {
    let trimmed = fileName.trimmingCharacters(in: .whitespaces)
    let match = trimmed.firstMatch(of: /\.[0-9A-Za-z]{1,10}$/)
    return match.map { String($0.output).lowercased() } ?? ""
  }

  func readStatus(sourceID: String) async throws -> SourceReadStatus {
    guard let token = session.authenticatedSession?.bearerToken else {
      throw CancellationError()
    }

    return try await api.readStatus(sourceID: sourceID, token: token)
  }

  func askMaterial(question: String, sourceIDs: [String]) async throws -> MaterialAnswer {
    try await cache.onboardingWrite { [api] identity in
      try await api.askMaterial(
        question: question, sourceIDs: sourceIDs, token: identity.bearerToken)
    }
  }

  /// Only from the learner's tap; nil once the questions are written.
  func prepareLevelTest(goalID: String) async throws -> String? {
    try await cache.onboardingWrite { [api] identity in
      try await api.prepareLevelTest(goalID: goalID, token: identity.bearerToken)
    }
  }

  /// `answerIndices` answers a confirmation, where every right option is picked. `audioDeferred`:
  /// "Can't listen now", which ends the listening questions without scoring this one.
  func answerLevelTest(
    goalID: String,
    questionID: String,
    answerIndex: Int?,
    answerIndices: [Int]? = nil,
    skipped: Bool,
    audioDeferred: Bool = false,
    duration: Duration,
    attemptID: String
  ) async throws -> LevelTest {
    let input = Components.Schemas.LanguageLevelTestAnswerInput(
      answerIndex: answerIndex, answerIndices: answerIndices, attemptId: attemptID,
      audioDeferred: audioDeferred ? true : nil,
      durationMs: Int(duration.components.seconds * 1000), questionId: questionID,
      skipped: skipped ? true : nil)

    // The plan's row says where the open test stands.
    return try await cache.learnerWrite(through: saves, invalidating: [.goals]) {
      [api] identity in
      try await api.answerLevelTest(input, goalID: goalID, token: identity.bearerToken)
    }
  }

  func languageTest(goalID: String, attemptID: String? = nil) async throws -> LevelTest {
    guard let token = session.authenticatedSession?.bearerToken else {
      throw CancellationError()
    }

    return try await api.languageTest(goalID: goalID, attemptID: attemptID, token: token)
  }

  /// The level test, which starts writing its questions when they don't exist.
  func startLanguageTest(goalID: String) async throws -> LevelTest {
    try await cache.onboardingWrite(invalidating: [.goals]) { [api] identity in
      try await api.startLanguageTest(goalID: goalID, token: identity.bearerToken)
    }
  }

  func finishLanguageTest(goalID: String, attemptID: String?) async throws -> LevelTestFinish {
    let finish = try await cache.learnerWrite(
      through: saves, invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
    ) { [api] identity in
      try await api.finishLanguageTest(
        goalID: goalID, attemptID: attemptID, token: identity.bearerToken)
    }

    onboarding(goalID: goalID).invalidate()
    return finish
  }

  /// A goal made from a draft's card. A create the server answered changes the draft only if it made
  /// the goal, which the write's invalidation already reads. One that failed without an answer may
  /// have made it, so the draft is stale until read again, and its card offers no create until then.
  private func create(
    from draftID: String, _ input: Components.Schemas.PathGoalCreateInput
  ) async throws -> CreatedGoals {
    do {
      return try await create(input)
    } catch let refusal as OnboardingError where refusal.isAnswer {
      throw refusal
    } catch {
      draft(id: draftID).invalidate()
      throw error
    }
  }

  private func create(
    _ input: Components.Schemas.PathGoalCreateInput, alsoInvalidating domains: Set<DataDomain> = []
  ) async throws -> CreatedGoals {
    let response = try await cache.onboardingWrite(
      invalidating: domains.union([.goals, .learningProfile])
    ) {
      [api] identity in
      try await api.createGoals(input, token: identity.bearerToken)
    }

    guard let goalID = response.goals.first?.id else {
      throw OnboardingError.failed(.unavailable)
    }

    return CreatedGoals(
      first: goalID, ids: response.goals.map(\.id), firstLesson: response.firstLesson?.value1,
      missions: response.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
  }

  private static func goalDraft(_ json: [String: Any]) throws -> Components.Schemas.PathGoalDraft {
    try JSONDecoder().decode(
      Components.Schemas.PathGoalDraft.self, from: JSONSerialization.data(withJSONObject: json))
  }
}

extension AppCache {
  /// Throws a product refusal as its `OnboardingError`, an `APIError` failure as
  /// `OnboardingError.failed`, and a result for a session that changed meanwhile as
  /// `CancellationError`, which screens ignore.
  func onboardingWrite<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [],
    _ write: (AuthenticatedSession) async throws -> Value
  ) async throws -> Value {
    try Self.onboardingValue(await onboardingMutation(invalidating: domains, write))
  }

  /// What the learner answered, finished or started over, which saves even when its screen closes
  /// first (`LearnerSaves`), so what it changes is read again once the server has it, never by a leave
  /// that cut the request short.
  func learnerWrite<Value: Sendable>(
    through saves: LearnerSaves, invalidating domains: Set<DataDomain>,
    _ write: @escaping @MainActor (AuthenticatedSession) async throws -> Value
  ) async throws -> Value {
    try Self.onboardingValue(
      await saves.save { await self.onboardingMutation(invalidating: domains, write) })
  }

  private func onboardingMutation<Value: Sendable>(
    invalidating domains: Set<DataDomain>,
    _ write: (AuthenticatedSession) async throws -> Value
  ) async -> MutationResult<Result<Value, OnboardingError>> {
    // A refusal changed nothing, so nothing is read again for it.
    let wrote: (Result<Value, OnboardingError>) -> Bool = { (try? $0.get()) != nil }

    return await mutate(invalidating: domains, wrote: wrote) {
      identity -> Result<Value, OnboardingError> in
      do {
        return .success(try await write(identity))
      } catch let refusal as OnboardingError {
        return .failure(refusal)
      }
    }
  }

  private static func onboardingValue<Value: Sendable>(
    _ result: MutationResult<Result<Value, OnboardingError>>
  ) throws -> Value {
    switch result {
    case .done(let outcome):
      return try outcome.get()
    case .failed(let error):
      throw OnboardingError.failed(error)
    case .obsolete:
      throw CancellationError()
    }
  }
}
