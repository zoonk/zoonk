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
  private var decks: [String: String?] = [:]

  @ObservationIgnored private let api: OnboardingAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let clients: APIClientFactory
  @ObservationIgnored private let session: SessionStore
  @ObservationIgnored private var drafts: [String: Resource<OnboardingDraft>] = [:]
  @ObservationIgnored private var onboardings: [String: Resource<GoalOnboarding>] = [:]
  @ObservationIgnored private var planLinks: [String: Resource<Components.Schemas.PlanLink>] = [:]
  @ObservationIgnored private var revealDays: [String: Resource<PlanRevealRead>] = [:]
  /// A test's answers, which save even when the learner leaves while one is on its way.
  @ObservationIgnored private let saves: LearnerSaves

  init(clients: APIClientFactory, cache: AppCache, session: SessionStore) {
    let api = OnboardingAPI(clients: clients)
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

  /// The new draft's id, once its card has been read, so the card opens on it.
  func understand(goal: String, material: SentMaterial) async throws -> String {
    try await ensureSession()
    let created = try await cache.onboardingWrite { [api] identity in
      try await api.understand(goal: goal, material: material, token: identity.bearerToken)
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
    var edit: [String: Any] = [
      "field": field.rawValue, "value": value.map { $0 as Any } ?? NSNull(),
    ]

    if field != .studyTime {
      edit["goal"] = goal
    }

    let draftEdit = try JSONDecoder().decode(
      Components.Schemas.OnboardingDraftEdit.self,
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

  func events(generationID: String, namespace: String? = nil) -> AsyncThrowingStream<
    GenerationEvent, Error
  > {
    clients.generationEvents(
      id: generationID, token: session.authenticatedSession?.bearerToken, namespace: namespace)
  }

  func found(deckID: String, generationID: String) {
    if decks[generationID] != .some(deckID) {
      decks[generationID] = .some(deckID)
    }
  }

  /// The deck a wait deals from, and whether one is on its way: the onboarding read names the
  /// deck at open, and the run's stream says when it's ready or that none is coming.
  func waitDeck(for view: GoalOnboarding) -> WaitDeck {
    if view.warmUp?.status == .ready {
      return WaitDeck(id: view.warmUp?.id, isComing: false)
    }

    if let generationID = view.generationId, let heard = decks[generationID] {
      return WaitDeck(id: heard, isComing: false)
    }

    return WaitDeck(id: nil, isComing: view.warmUp?.status == .writing)
  }

  /// Follows a goal's run until it says whether its deck is ready, so every wait after it knows.
  /// Returns the deck once it's ready; nil when the run ended its deck step without one, or ended.
  func followDeck(generationID: String) async -> String? {
    do {
      for try await event in events(generationID: generationID) {
        if let id = event.warmUpID {
          found(deckID: id, generationID: generationID)
          return id
        }

        if event.step == "warmUpFailed", event.status == "completed" {
          break
        }
      }
    } catch is GenerationStopped {
      // A stopped run writes no deck.
    } catch {
      // A broken stream says nothing about the deck.
      return nil
    }

    if !Task.isCancelled {
      decks[generationID] = .some(nil)
    }

    return nil
  }

  /// In the draft's `timeZone`, which counted the learner's today for the card's dates.
  func createGoals(
    _ goals: [Components.Schemas.GoalDraftOutput],
    from draftID: String,
    schedule: Components.Schemas.GoalUnderstandingGoals.SchedulePayload,
    timeZone: String
  ) async throws -> String {
    try await create(
      from: draftID,
      .init(
        dailyMinutes: schedule.dailyMinutes,
        goals: try goals.map { try PracticeJSON.recode($0) },
        studyDays: schedule.studyDays,
        studyTime: schedule.studyTime,
        timeZone: timeZone))
  }

  /// `pausing` pauses that goal in the same write; a start the server refuses pauses nothing.
  func startWaitingGoal(_ goal: LearnerWaitingGoal, pausing pausedGoalID: String? = nil)
    async throws -> String
  {
    var input: Components.Schemas.GoalCreateInput = try PracticeJSON.recode(goal.input)
    input.timeZone = TimeZone.current.identifier
    input.pauseGoalId = pausedGoalID
    return try await create(input, alsoInvalidating: pausedGoalID == nil ? [] : [.learnerModel])
  }

  func createExplanation(draft: OnboardingDraft, question: String) async throws -> String {
    try await create(
      from: draft.id,
      .init(
        dailyMinutes: Self.explanationMinutes,
        goals: [
          try Self.goalDraft([
            "details": ["onboardingId": draft.id, "question": draft.prompt],
            "kind": "explain",
            "language": OnboardingAPI.language,
            "prompt": draft.prompt,
            "title": question,
          ])
        ],
        timeZone: TimeZone.current.identifier))
  }

  func createMusicianship(draft: OnboardingDraft, instrument: String) async throws -> String {
    try await create(
      from: draft.id,
      .init(
        dailyMinutes: Self.musicianshipMinutes,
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
        timeZone: TimeZone.current.identifier))
  }

  func joinInstrumentWaitlist(instrument: String) async throws -> WaitlistOutcome {
    try await cache.onboardingWrite { [api] identity in
      try await api.joinInstrumentWaitlist(instrument: instrument, token: identity.bearerToken)
    }
  }

  func onboarding(goalID: String) -> Resource<GoalOnboarding> {
    if let resource = onboardings[goalID] {
      return resource
    }

    // Read again each time setup opens: Settings › About you and the Memory switch change which
    // questions it asks, and this flow's own answers carry the new value in their response.
    let resource: Resource<GoalOnboarding> = cache.resource(audience: .signedIn, maxAge: .zero) {
      [api] session in
      guard let session else {
        return nil
      }

      return try await api.onboarding(goalID: goalID, token: session.bearerToken)
    }

    onboardings[goalID] = resource
    return resource
  }

  /// About you answers also change memory and what the learner model reads.
  func answer(_ answer: OnboardingAnswer, goalID: String) async throws -> GoalOnboarding {
    let updated = try await cache.onboardingWrite(
      invalidating: [.goals, .learningProfile, .memory, .learnerModel]
    ) {
      [api] identity in
      try await api.answer(answer, goalID: goalID, token: identity.bearerToken)
    }

    onboarding(goalID: updated.goal.id).update { _ in updated }
    return updated
  }

  /// The reveal's Today: the goal's first day as Today will show it. Reading it writes nothing.
  func revealToday(goalID: String) -> Resource<PlanRevealRead> {
    if let resource = revealDays[goalID] {
      return resource
    }

    let resource: Resource<PlanRevealRead> = cache.resource(
      audience: .signedIn, domains: [.goals, .learnerModel, .userProgress]
    ) { [api] session in
      guard let session else {
        return nil
      }

      return try await api.revealToday(goalID: goalID, token: session.bearerToken)
    }

    revealDays[goalID] = resource
    return resource
  }

  /// The reveal's action: until it's saved, resume and Today bring the learner back to the plan.
  func markPlanRevealed(goalID: String) async throws {
    try await cache.onboardingWrite(invalidating: [.goals]) { [api] identity in
      try await api.markPlanRevealed(goalID: goalID, token: identity.bearerToken)
    }

    onboarding(goalID: goalID).invalidate()
  }

  func writeGoal(goalID: String) async throws -> String {
    try await cache.onboardingWrite { [api] identity in
      try await api.writeGoal(goalID: goalID, token: identity.bearerToken)
    }
  }

  func startOver(goalIDs: [String]) async throws {
    try await cache.onboardingWrite(invalidating: [.goals, .learningProfile]) { [api] identity in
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

  /// `attempt` is the test taken from the plan the answer counts in; nil for onboarding's and the
  /// Focus test.
  func answerPlacement(
    goalID: String,
    itemID: String,
    answer: PracticeAnswer,
    duration: Duration,
    attempt: PlacementAttempt? = nil
  ) async throws -> Components.Schemas.PlacementAnswerResult {
    let input = Components.Schemas.PlacementAnswerInput(
      answer: try PracticeJSON.recode(answer),
      durationMs: Int(duration.components.seconds * 1000),
      itemId: itemID,
      attemptId: attempt?.id,
      timeZone: TimeZone.current.identifier)

    return try await cache.learnerAnswer(through: saves, invalidating: [.learnerModel]) {
      [api] identity in
      try await api.answerPlacement(input, goalID: goalID, token: identity.bearerToken)
    }
  }

  /// An exam goal's answer is its Focus test as it stands after it.
  @discardableResult
  func finishPlacement(goalID: String, fromScratch: Bool = false) async throws -> FocusTest? {
    try await cache.onboardingWrite(
      invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
    ) {
      [api] identity in
      try await api.completePlacement(
        goalID: goalID, fromScratch: fromScratch, token: identity.bearerToken)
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
    try await cache.onboardingWrite(
      invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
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

  func startFromPlanLink(id: String, dailyMinutes: Int) async throws -> (
    goalID: String, isNew: Bool
  ) {
    try await ensureSession()
    return try await cache.onboardingWrite(invalidating: [.goals, .learningProfile]) {
      [api] identity in
      try await api.startFromPlanLink(
        id: id, dailyMinutes: dailyMinutes, token: identity.bearerToken)
    }
  }

  /// `aim` asks about a language goal's other aim; nil answers for its own.
  func timeAdvice(
    goalID: String, week: ScheduleWeek, dailyMinutes: Int, aim: String? = nil
  ) async throws -> TimeAdvice {
    guard let token = session.authenticatedSession?.bearerToken else {
      throw CancellationError()
    }

    return try await api.timeAdvice(
      goalID: goalID, week: week, dailyMinutes: dailyMinutes, aim: aim, token: token)
  }

  func timeToCover(goalID: String, week: ScheduleWeek) async throws -> TimeToCover {
    guard let token = session.authenticatedSession?.bearerToken else {
      throw CancellationError()
    }

    return try await api.timeToCover(goalID: goalID, week: week, token: token)
  }

  /// Like `attachFile`, it saves even when the screen that asked goes away first.
  func attach(_ material: MaterialInput) async throws -> AttachedSource {
    try await Task { [cache, api] in
      try await cache.onboardingWrite(invalidating: [.allowance]) { identity in
        try await api.attach(material, token: identity.bearerToken)
      }
    }.value
  }

  /// The file's name stays out of its path, as on the web (`getSourceUploadPathname`): Blob's SDK
  /// can't sign a path that isn't ASCII. A new id names each file, and its extension tells Blob its
  /// type.
  func attachFile(_ file: URL, goal: (id: String, language: String)? = nil) async throws
    -> AttachedSource
  {
    guard let userID = session.account?.user.id else {
      throw OnboardingError.signUpRequired
    }

    let fileName = file.lastPathComponent
    let id = UUID().uuidString.lowercased()
    let pathname = "sources/\(userID)/\(id)\(Self.uploadExtension(fileName))"

    return try await Task { [cache, api] in
      try await cache.onboardingWrite(invalidating: [.allowance]) { identity in
        try await api.upload(file: file, pathname: pathname, token: identity.bearerToken)
        return try await api.attach(
          .file(pathname, fileName: fileName, goal: goal), token: identity.bearerToken)
      }
    }.value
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
    return try await cache.learnerAnswer(through: saves, invalidating: [.goals]) {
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

  func finishLanguageTest(goalID: String, attemptID: String?) async throws -> PlacementTestResult? {
    let result = try await cache.onboardingWrite(
      invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
    ) { [api] identity in
      try await api.finishLanguageTest(
        goalID: goalID, attemptID: attemptID, token: identity.bearerToken)
    }

    onboarding(goalID: goalID).invalidate()
    return result
  }

  func levelTestOut(goalID: String, attemptID: String) async throws -> LevelTestOut {
    guard let token = session.authenticatedSession?.bearerToken else {
      throw CancellationError()
    }

    return try await api.levelTestOut(goalID: goalID, attemptID: attemptID, token: token)
  }

  func startLevelTestOut(goalID: String, level: String) async throws -> LevelTestOut {
    try await cache.onboardingWrite(invalidating: [.goals]) { [api] identity in
      try await api.startLevelTestOut(goalID: goalID, level: level, token: identity.bearerToken)
    }
  }

  func answerLevelTestOut(
    goalID: String, attemptID: String, itemID: String, answer: PracticeAnswer, duration: Duration
  ) async throws -> LevelTestOut {
    try await cache.learnerAnswer(through: saves, invalidating: [.learnerModel]) {
      [api] identity in
      try await api.answerLevelTestOut(
        goalID: goalID, attemptID: attemptID, itemID: itemID, answer: answer,
        durationMs: Int(duration.components.seconds * 1000), token: identity.bearerToken)
    }
  }

  func finishLevelTestOut(goalID: String, attemptID: String) async throws -> LevelTestOut {
    try await cache.onboardingWrite(
      invalidating: [.goals, .learnerModel, .learningProfile, .userProgress]
    ) { [api] identity in
      try await api.finishLevelTestOut(
        goalID: goalID, attemptID: attemptID, token: identity.bearerToken)
    }
  }

  /// A goal made from a draft's card. A create the server answered changes the draft only if it made
  /// the goal, which the write's invalidation already reads. One that failed without an answer may
  /// have made it, so the draft is stale until read again, and its card offers no create until then.
  private func create(
    from draftID: String, _ input: Components.Schemas.GoalCreateInput
  ) async throws -> String {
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
    _ input: Components.Schemas.GoalCreateInput, alsoInvalidating domains: Set<DataDomain> = []
  ) async throws -> String {
    let response = try await cache.onboardingWrite(
      invalidating: domains.union([.goals, .learningProfile])
    ) {
      [api] identity in
      try await api.createGoals(input, token: identity.bearerToken)
    }

    guard let goalID = response.goals.first?.id else {
      throw OnboardingError.failed(.unavailable)
    }

    return goalID
  }

  private static let explanationMinutes = 5

  private static let musicianshipMinutes = 15

  private static func goalDraft(_ json: [String: Any]) throws -> Components.Schemas.GoalDraft {
    try JSONDecoder().decode(
      Components.Schemas.GoalDraft.self, from: JSONSerialization.data(withJSONObject: json))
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

  /// A test's answer, which saves even when its screen closes first (`LearnerSaves`), so what it
  /// changes is read again once the server has it, never by a leave that cut the request short.
  func learnerAnswer<Value: Sendable>(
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
