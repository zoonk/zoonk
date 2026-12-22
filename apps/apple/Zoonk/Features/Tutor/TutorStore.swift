import Foundation
import Observation

@MainActor
@Observable
final class TutorStore {
  @ObservationIgnored private let api: any TutorAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let saves: LearnerSaves
  private let onDecision: TutorConversation.OnDecision?
  @ObservationIgnored private let moments: MissionMomentInbox?
  @ObservationIgnored private var conversations: [String: TutorConversation] = [:]
  @ObservationIgnored private var owner: AuthenticatedSession?

  init(
    api: any TutorAPIClient, cache: AppCache, moments: MissionMomentInbox? = nil,
    onDecision: TutorConversation.OnDecision? = nil
  ) {
    self.onDecision = onDecision
    self.api = api
    self.cache = cache
    self.moments = moments
    saves = LearnerSaves(cache: cache)
  }

  /// The buddy's proposal answered outside its chat, such as on the Plan.
  func decide(_ change: Components.Schemas.PlanChange, goalId: String, decision: PlanChangeDecision)
    async -> MutationResult<Components.Schemas.PlanChange>
  {
    await saves.save { [api, cache, moments] in
      switch await saveBuddyProposal(
        change, goalId: goalId, decision: decision, api: api, cache: cache)
      {
      case .done(let answered):
        moments?.hear(answered.missions)
        return .done(answered.change)
      case .failed(let error): return .failed(error)
      case .obsolete: return .obsolete
      }
    }
  }

  func forget(_ scope: TutorScope) {
    conversations.removeValue(forKey: scope.conversationKey)
  }

  /// A later scope for the same conversation (a question now checked) is what its next question is
  /// about. `isNew` when the app just named it, so there's nothing to read until it's asked.
  func conversation(_ scope: TutorScope, isNew: Bool = false) -> TutorConversation {
    if owner != cache.session.authenticatedSession {
      owner = cache.session.authenticatedSession
      conversations = [:]
    }

    if let conversation = conversations[scope.conversationKey] {
      conversation.scope = scope
      return conversation
    }

    let conversation = TutorConversation(
      scope: scope, isNew: isNew, api: api, cache: cache,
      onDecision: onDecision)
    conversations[scope.conversationKey] = conversation
    return conversation
  }
}

@MainActor
@Observable
final class TutorConversation {
  let thread: Resource<TutorThreadPage>
  typealias OnDecision =
    @MainActor (Components.Schemas.TeachingChangeDecision, _ lessonId: String, _ stepId: String) ->
    Void
  private let onDecision: OnDecision?

  var draft = ""
  /// The question on its way to the server, shown as sent until its saved turn takes its place.
  private(set) var asking: TutorTurn?
  private(set) var answeringID: String?
  private(set) var askFailure: TutorFailure?
  private(set) var answerFailures: [String: TutorFailure] = [:]
  private(set) var memoryChanges: [String: [TutorMemoryChange]] = [:]
  private(set) var memoryUndos: [String: MemoryUndo] = [:]
  private(set) var missionMoment: Components.Schemas.StudyMissionMoment?
  /// The onboarding missions the learner's last question or accepted change finished.
  private(set) var finishedMissions: [OnboardingMissions.MissionKey] = []
  private(set) var isLoadingEarlier = false
  private(set) var earlierFailed = false

  @ObservationIgnored var scope: TutorScope
  private let opening: ConversationOpening
  @ObservationIgnored private let api: any TutorAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let saves: LearnerSaves
  /// Main's chosen suggestion: sent by its id while the draft still says it.
  @ObservationIgnored private var draftSuggestion: TutorSuggestion?
  @ObservationIgnored private var preparedOffers: Set<UUID> = []
  /// A question whose reply never came, sent again with its request id so it's asked once.
  /// The time limits are read at; a test sets it.
  var now: () -> Date = { .now }
  private var unresolved: (question: String, suggestion: String?, id: String)?

  init(
    scope: TutorScope, isNew: Bool = false, api: any TutorAPIClient, cache: AppCache,
    onDecision: OnDecision? = nil
  ) {
    self.onDecision = onDecision
    self.scope = scope
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
    let key = scope
    let opening = ConversationOpening(isNew: isNew)
    self.opening = opening

    let domains: Set<DataDomain> =
      scope.lessonId == nil ? [.userSubscription] : [.userSubscription, .buddyConversations]
    thread = cache.resource(audience: .signedIn, domains: domains) { session in
      guard let session else {
        return nil
      }

      if opening.isNew {
        return .empty
      }

      return try await api.thread(key, cursor: nil, token: session.bearerToken)
    }
  }

  /// Named by the app and nothing asked in it yet.
  var isNew: Bool {
    opening.isNew
  }

  /// Mirrors main's `getShownLessonQuestionSession`: questions about a checked answer show while
  /// that answer is in view, or while one still holds up a new question.
  var turns: [TutorTurn] {
    let turns = thread.value?.turns ?? []

    guard !scope.isAboutCheckedAnswer else {
      return turns
    }

    return turns.filter { $0.about != .answer || $0.isInProgress }
  }

  /// Nothing can be sent until it lifts, so its notice sits over the composer, which keeps what
  /// the learner wrote; then sending is back and the server decides again.
  var limit: TutorFailure? {
    heldLimit?.isLifted(at: now()) == true ? nil : heldLimit
  }

  /// A short break that stopped sending has passed, until the learner sends again.
  var isShortBreakOver: Bool {
    if case .slowDown = heldLimit {
      return limit == nil
    }

    return false
  }

  /// The limit refusal the composer answers to, lifted or not.
  private var heldLimit: TutorFailure? {
    if let askFailure, askFailure.isLimit { return askFailure }
    let questions = thread.value?.turns ?? []
    return questions.reversed().lazy.compactMap { turn -> TutorFailure? in
      guard turn.status == .failed, let failure = self.answerFailures[turn.id], failure.isLimit
      else { return nil }
      return turn.id == questions.last?.id || !failure.isLifted(at: self.now()) ? failure : nil
    }.first
  }

  var isAsking: Bool {
    asking != nil
  }

  /// Being sent, or lost on its way: the next send asks it again, so nothing else is offered.
  var hasUnsentQuestion: Bool {
    unresolved != nil
  }

  var canAsk: Bool {
    thread.value != nil && !isAsking && answeringID == nil && limit == nil
      && !turns.contains(where: \.isInProgress)
  }

  var canSendDraft: Bool {
    canAsk && (hasUnsentQuestion || !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
  }

  func send() async {
    let question = unresolved?.question ?? draft.trimmingCharacters(in: .whitespacesAndNewlines)

    guard !question.isEmpty else {
      return
    }

    let suggestion = draftSuggestion.flatMap { $0.label == question ? $0.lessonSuggestionID : nil }
    await ask(question, suggestion: suggestion)
  }

  /// Ready in the composer, never sent on its own; drawing the panel again keeps what the learner
  /// made of it.
  func prepare(_ draft: TutorDraft) {
    guard preparedOffers.insert(draft.offer).inserted else { return }
    fill(draft)
  }

  /// While an earlier question still needs its answer, the suggestion waits in the composer, unless
  /// the learner typed there while the thread loaded. A learner who left meanwhile isn't asked for;
  /// the offer is taken only once the thread is read, so a panel drawn again in the left one's place
  /// (a pane turned sheet) still asks it, once.
  func ask(_ draft: TutorDraft) async {
    guard !preparedOffers.contains(draft.offer) else { return }
    let typed = self.draft
    await thread.load()

    guard !Task.isCancelled, preparedOffers.insert(draft.offer).inserted else {
      return
    }

    guard self.draft == typed else { return }
    if canAsk && !hasUnsentQuestion {
      await send(draft.suggestion)
    } else {
      fill(draft)
    }
  }

  private func fill(_ draft: TutorDraft) {
    self.draft = draft.suggestion.label
    draftSuggestion = draft.suggestion
  }

  /// A lesson's own suggestion goes by its id, so its shared answer is reused.
  func send(_ suggestion: TutorSuggestion) async {
    await ask(suggestion.label, suggestion: suggestion.lessonSuggestionID)
  }

  func canRetry(_ id: String) -> Bool {
    answeringID == nil && !isAsking && !turns.contains { $0.id != id && $0.isInProgress }
  }

  func retryAnswer(_ id: String) async {
    guard canRetry(id), let turn = turns.first(where: { $0.id == id }),
      turn.status == .pending || turn.status == .failed
    else {
      return
    }

    await streamAnswer(id)
  }

  func checkAgain(_ id: String) async {
    guard let session = cache.session.authenticatedSession,
      await !readAgain(id, session: session)
    else {
      return
    }

    answerFailures[id] = .failed
  }

  func loadEarlier() async {
    guard let page = thread.value, page.hasMore, let cursor = page.nextCursor, !isLoadingEarlier,
      let session = cache.session.authenticatedSession
    else {
      return
    }

    let revision = thread.revision
    isLoadingEarlier = true
    earlierFailed = false
    defer { isLoadingEarlier = false }

    do {
      let earlier = try await api.thread(scope, cursor: cursor, token: session.bearerToken)

      guard thread.revision == revision else {
        return
      }

      thread.update { page in
        TutorThreadPage(
          turns: earlier.turns + page.turns, hasMore: earlier.hasMore,
          nextCursor: earlier.nextCursor)
      }
    } catch {
      earlierFailed = !(error is CancellationError)
    }
  }

  func decide(
    _ change: Components.Schemas.PlanChange, in turnID: String, decision: PlanChangeDecision
  ) async -> MutationResult<Void> {
    guard let goalId = scope.goalId else {
      return .failed(.unavailable)
    }

    return await saves.save { [self] in
      let result = await saveBuddyProposal(
        change, goalId: goalId, decision: decision, api: api, cache: cache)
      switch result {
      case .done(let answered):
        update(turnID) { $0.planChange = answered.change }
        finishedMissions = answered.missions?.finished ?? []
        return .done(())
      case .failed(let error): return .failed(error)
      case .obsolete: return .obsolete
      }
    }
  }

  var drawingIDs: [String] {
    turns.compactMap { $0.figure?.status == .drawing ? $0.id : nil }
  }

  func followDrawings() async {
    guard let session = cache.session.authenticatedSession else { return }
    let deadline = ContinuousClock.now + .seconds(120)
    while !drawingIDs.isEmpty, ContinuousClock.now < deadline {
      do { try await Task.sleep(for: .seconds(2)) } catch { return }
      for id in drawingIDs {
        guard !Task.isCancelled, cache.session.authenticatedSession == session else { return }
        await refreshDrawing(id, session: session)
      }
    }
  }

  func refreshDrawing(_ id: String, session: AuthenticatedSession) async {
    do {
      let read = try await api.question(id: id, token: session.bearerToken)
      guard !Task.isCancelled, cache.session.authenticatedSession == session,
        let figure = read.figure, figure.status != .drawing,
        let current = thread.value?.turns.first(where: { $0.id == id }),
        current.figure?.id == figure.id, current.figure?.status == .drawing
      else { return }
      update(id) {
        $0.figure = figure
        if let change = read.teachingChange { $0.teachingChange?.canApply = change.canApply }
      }
    } catch APIError.unauthorized {
      await cache.session.expire(session)
    } catch {
      return
    }
  }

  func decideTeachingChange(_ changeID: String, in turnID: String, status: TeachingDecision) async
    -> Bool
  {
    let result = await saves.save { [self] in
      guard let turn = thread.value?.turns.first(where: { $0.id == turnID }),
        turn.teachingChange?.id == changeID
      else { return MutationResult<Void>.obsolete }
      let result = await cache.mutate(invalidating: [.learningProfile]) { identity in
        try await api.decideTeachingChange(
          id: changeID, status: status, token: identity.bearerToken)
      }
      switch result {
      case .done(let answer):
        update(turnID) {
          $0.teachingChange = answer.change
          $0.figure = answer.figure?.value1
        }
        if let lessonId = scope.lessonId, case .id(let stepId) = turn.step {
          onDecision?(answer, lessonId, stepId)
        }
        return .done(())
      case .obsolete: return .obsolete
      case .failed(let error): return .failed(error)
      }
    }
    if case .failed = result { return false }
    return true
  }

  func undoMemory(of turnID: String) async {
    guard let changes = memoryChanges[turnID], memoryUndos[turnID]?.canUndo ?? true else {
      return
    }

    memoryUndos[turnID] = .undoing

    let result = await cache.mutate(invalidating: [.memory]) { identity in
      try await api.undoMemoryChanges(changes, token: identity.bearerToken)
    }

    switch result {
    case .done(let undone):
      memoryUndos[turnID] = undone ? .undone : .changedSince
    case .failed:
      memoryUndos[turnID] = .failed
    case .obsolete:
      memoryUndos[turnID] = nil
    }
  }

  private func ask(_ question: String, suggestion: String?) async {
    guard canAsk, let session = cache.session.authenticatedSession else {
      return
    }

    let request = unresolved ?? (question, suggestion, UUID().uuidString.lowercased())
    // The question may be saved even when its reply never comes, so a read from now on asks.
    opening.isNew = false
    // The composer's words leave with the question they say, and come back if it isn't asked.
    let taken =
      draft.trimmingCharacters(in: .whitespacesAndNewlines) == request.question ? draft : ""
    unresolved = request
    asking = TutorTurn(
      id: request.id, question: request.question, status: .pending, createdAt: .now,
      about: scope.about, step: scope.step)
    askFailure = nil

    if !taken.isEmpty {
      draft = ""
    }

    do {
      let asked = try await api.ask(
        scope, question: request.question, suggestion: request.suggestion, requestId: request.id,
        token: session.bearerToken)

      asking = nil
      unresolved = nil

      guard cache.session.authenticatedSession == session else {
        return
      }

      thread.update { page in
        var page = page
        page.turns.removeAll { $0.id == asked.turn.id }
        page.turns.append(asked.turn)
        return page
      }

      missionMoment = asked.missionMoment
      finishedMissions = asked.onboardingMissions?.finished ?? []
      // A learner's first question earns the Diamond glasses, which the collection and the buddy
      // count read as progress.
      var changed: Set<DataDomain> = [.userProgress]

      if asked.missionMoment != nil {
        changed.insert(.userSession)
      }

      if case .plan = scope {
        changed.insert(.buddyConversations)
      }

      cache.invalidate(changed)

      if asked.turn.status == .pending || asked.turn.status == .failed {
        await streamAnswer(asked.turn.id)
      }
    } catch {
      asking = nil

      if draft.isEmpty {
        draft = taken
      }

      await fail(asking: request, error: error, session: session)
    }
  }

  private func fail(
    asking request: (question: String, suggestion: String?, id: String), error: Error,
    session: AuthenticatedSession
  ) async {
    switch error {
    case TutorFailure.conflict:
      unresolved = nil

      // An earlier question goes first, so this one waits in the composer, still going by its
      // suggestion. It's there before the read, so a question sent during it can't be overwritten.
      if draft.isEmpty {
        draft = request.question

        if let suggestion = request.suggestion {
          draftSuggestion = TutorSuggestion(
            id: suggestion, label: request.question, lessonSuggestionID: suggestion)
        }
      }

      await thread.refresh()
    case let failure as TutorFailure:
      unresolved = nil
      askFailure = failure
    case APIError.unauthorized:
      unresolved = nil
      await cache.session.expire(session)
    case is CancellationError:
      break
    default:
      // The question may have been saved: the next send asks it again with the same id.
      askFailure = .failed

      if draft.isEmpty, let unresolved {
        draft = unresolved.question
      }
    }
  }

  private func streamAnswer(_ id: String) async {
    guard let session = cache.session.authenticatedSession else {
      return
    }

    answeringID = id
    answerFailures[id] = nil
    update(id) {
      $0.status = .running
      $0.linksVerified = false
    }

    var text = ""
    var saved = false

    do {
      for try await event in api.answer(questionId: id, token: session.bearerToken) {
        guard cache.session.authenticatedSession == session else {
          answeringID = nil
          return
        }

        switch event {
        case .text(let delta):
          text += delta
          update(id) { $0.answer = text }
        case .savedAnswer(let answer):
          text = answer
          update(id) {
            $0.answer = answer
            $0.linksVerified = true
          }
        case .planChange(let change):
          update(id) { $0.planChange = change }
        case .planChangesReplaced(let ids):
          markReplaced(ids)
        case .teachingChange(let change):
          update(id) { $0.teachingChange = change }
          if change.status == .applied { cache.invalidate([.learningProfile]) }
        case .figure(let figure):
          update(id) { $0.figure = figure }
        case .toolOffer(let offer):
          update(id) { $0.toolOffer = offer }
        case .memory(let changes):
          memoryChanges[id] = changes
          cache.invalidate([.memory])
        case .finish:
          saved = true
          answeringID = nil
          update(id) { $0.status = .completed }
        }
      }

      if !saved {
        await finishUnsaved(id, text: text, session: session)
      }
    } catch {
      if !saved {
        update(id) { $0.status = .failed }
        answerFailures[id] = error as? TutorFailure ?? failure(from: error)
      }

      if error as? APIError == .unauthorized {
        await cache.session.expire(session)
      }
    }

    answeringID = nil
  }

  /// A stream can end without saying the answer was saved when it was cut short, so the saved
  /// question says how it went. None at all, or no way to read it, is a failure.
  private func finishUnsaved(_ id: String, text: String, session: AuthenticatedSession) async {
    if !text.isEmpty, await readAgain(id, session: session) {
      return
    }

    guard cache.session.authenticatedSession == session else {
      return
    }

    var failed = false

    update(id) { turn in
      if turn.status != .completed {
        turn.status = .failed
        failed = true
      }
    }

    if failed {
      answerFailures[id] = .failed
    }
  }

  /// Takes the saved question once its answer is saved. Until then the text that came stays,
  /// without links, still being written or failed; a saved answer is never replaced. False when
  /// the question couldn't be read.
  private func readAgain(_ id: String, session: AuthenticatedSession) async -> Bool {
    do {
      let turn = try await api.question(id: id, token: session.bearerToken)

      guard cache.session.authenticatedSession == session else {
        return true
      }

      update(id) { current in
        if current.status == .completed {
          return
        }

        if turn.status == .completed {
          current = turn
        } else {
          current.status = turn.status == .running ? .running : .failed
        }
      }

      if turn.status == .pending || turn.status == .failed {
        answerFailures[id] = .failed
      }
    } catch APIError.unauthorized {
      await cache.session.expire(session)
    } catch {
      return false
    }

    return true
  }

  private func failure(from error: Error) -> TutorFailure {
    switch error as? APIError {
    case .unauthorized:
      .signedOut
    case .notFound:
      .gone
    case .network, .unavailable, .updateNeeded, nil:
      .failed
    }
  }

  private func markReplaced(_ ids: [String]) {
    thread.update { page in
      var page = page

      for index in page.turns.indices {
        if let change = page.turns[index].planChange, ids.contains(change.id) {
          page.turns[index].planChange?.status = .replaced
        }
      }

      return page
    }
  }

  private func update(_ id: String, _ change: (inout TutorTurn) -> Void) {
    thread.update { $0.updating(id, change) }
  }
}

@MainActor
@Observable
private final class ConversationOpening {
  var isNew: Bool

  init(isNew: Bool) {
    self.isNew = isNew
  }
}

/// A suggestion offered once.
struct TutorDraft: Hashable, Sendable {
  let suggestion: TutorSuggestion
  let offer: UUID
  var sendsAtOnce = false
}

/// A lesson's own suggestion carries its id.
struct TutorSuggestion: Identifiable, Hashable, Sendable {
  let id: String
  let label: String
  var lessonSuggestionID: String?
}

@MainActor
private func saveBuddyProposal(
  _ change: Components.Schemas.PlanChange, goalId: String, decision: PlanChangeDecision,
  api: any TutorAPIClient, cache: AppCache
) async -> MutationResult<(change: Components.Schemas.PlanChange, missions: OnboardingMissions?)> {
  let result = await cache.mutate(
    invalidating: decision == .declined ? [.goals] : [.goals, .userSession]
  ) { identity in
    try await api.decidePlanChange(
      goalId: goalId, changeId: change.id, decision: decision, quote: change.quote?.value1,
      token: identity.bearerToken)
  }

  switch result {
  case .done(let decided):
    var updated = change
    updated.canApply = decided.canApply
    updated.canUndo = decided.canUndo
    updated.status = .init(rawValue: decided.status.rawValue) ?? .unrecognized
    updated.quote = decided.quote.map { .init(value1: $0.value1) } ?? change.quote
    updated.effect = decided.effect.map { .init(value1: $0.value1) }
    // "Not now" and Undo are no step.
    let missions =
      decision == .applied
      ? decided.onboardingMissions.flatMap { OnboardingMissions($0.value1) } : nil
    return .done((updated, missions))
  case .failed(let error):
    return .failed(error)
  case .obsolete:
    return .obsolete
  }
}
