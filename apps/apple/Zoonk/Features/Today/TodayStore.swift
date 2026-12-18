import Foundation
import Observation

/// Reading Today never writes: a set and the day's record open with the learner's tap (a POST).
@MainActor
@Observable
final class TodayStore {
  let today: Resource<TodayContent>

  /// Why a stop the learner started waits, for the session's screen to say; never for another
  /// learner.
  private var writings: [StopPlace: (owner: AuthenticatedSession, writing: StopWriting)] = [:]

  /// The lesson the learner just skipped, offered back with Undo wherever they land, until they
  /// move on, and only to them.
  private(set) var skippedLesson: SkippedLesson?

  @ObservationIgnored private let api: any StudyAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private var languageTodays: [String: Resource<LanguageTodayView>] = [:]
  @ObservationIgnored private let saves: LearnerSaves

  private static let stopDomains: Set<DataDomain> = [
    .allowance, .goals, .userProgress, .userSession,
  ]

  init(api: any StudyAPIClient, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
    today = cache.resource(
      audience: .signedIn,
      domains: [
        .allowance, .goals, .learningProfile, .userProgress, .userSession, .userSubscription,
      ]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.getToday(
        token: session.bearerToken, timeZone: TimeZone.current.identifier)
    }
  }

  /// The onboarding missions a write answered with, on Today at once. The write that ended the last
  /// of them says nothing more of them, so Today says the daily ones come tomorrow.
  func show(_ missions: OnboardingMissions?) {
    today.update { content in
      guard case .goal(var view) = content else { return content }

      if view.onboardingMissions != nil, missions?.areOver != false {
        view.dailyMissionsTomorrow = true
      }

      view.onboardingMissions = missions
      return .goal(view)
    }
  }

  func languageToday(goalID: String) -> Resource<LanguageTodayView> {
    if let resource = languageTodays[goalID] {
      return resource
    }

    let api = api
    let resource: Resource<LanguageTodayView> = cache.resource(
      audience: .signedIn, domains: [.goals, .userProgress, .userSession, .userSubscription]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.getLanguageToday(token: session.bearerToken, goalID: goalID)
    }

    languageTodays[goalID] = resource
    return resource
  }

  var view: TodayView? {
    guard case .goal(let view) = today.value else {
      return nil
    }

    return view
  }

  /// Search can start a step missing from Today's cached block. A skip or a changed plan
  /// already supplied what comes next, even while the rest of Today refreshes.
  func sessionState(for place: StopPlace?) -> LoadState<TodayContent> {
    guard let place, writing(place) != nil else { return today.state }
    guard let view, view.goal.id == place.goalID,
      view.next.open?.startableStop(place.stopKey) != nil
    else { return today.freshState }
    return today.state
  }

  func show(_ next: GoalNext, goalID: String) {
    today.update { content in
      guard case .goal(var view) = content, view.goal.id == goalID else {
        return content
      }

      view.next = next
      return .goal(view)
    }
  }

  func writing(_ place: StopPlace) -> StopWriting? {
    guard let asked = writings[place], asked.owner == cache.session.authenticatedSession else {
      return nil
    }

    return asked.writing
  }

  /// A start the learner walked away from before it answered opens nothing.
  func start(_ request: StopPlace, afterWriting: Bool = false) async
    -> MutationResult<StudyDestination>
  {
    skippedLesson = nil
    let result = await cache.mutate(invalidating: Self.stopDomains) { [api] identity in
      let start = try await api.startStop(
        token: identity.bearerToken, request: request, afterWriting: afterWriting)

      // Opening a written question is its start: the tap admits the grading, or starts writing it.
      guard case .started(.StudyBlockOpeningEssay(let essay), _) = start else {
        return (start, WritingStart?.none)
      }

      return (
        start, try await api.startWriting(token: identity.bearerToken, blockID: essay.blockId)
      )
    }

    switch result {
    case .done(let (start, writing)):
      return .done(opened(start, writing: writing, request: request))
    case .failed(let error):
      cache.invalidate([.userSession])
      return .failed(error)
    case .obsolete:
      return .obsolete
    }
  }

  private func opened(_ start: StopStart, writing: WritingStart?, request: StopPlace)
    -> StudyDestination
  {
    writings[request] = nil

    switch start {
    case .started(let opening, let next):
      show(next, goalID: request.goalID)

      if case .essay(let blockID, _) = StudyDestination(opening) {
        return .essay(blockID: blockID, start: writing)
      }

      return StudyDestination(opening)
    case .changed(let next):
      show(next, goalID: request.goalID)
      return .changed(next)
    case .waiting(let writing):
      // `mutate` answers `done` only while the learner who tapped is still the one signed in.
      if let owner = cache.session.authenticatedSession {
        writings[request] = (owner, writing)
      }

      return .upNext(request)
    case .plusRequired:
      return .subscription
    case .needsChoice:
      return .examChoice
    }
  }

  func startNext() async -> MutationResult<StudyDestination> {
    guard let view, let stop = view.next.upNext else {
      return .done(.today)
    }

    if stop.needsIntro { return .done(.upNext(StopPlace(goalID: view.goal.id, stopKey: stop.key))) }
    return await start(StopPlace(stop, goalID: view.goal.id))
  }

  func deferMock(_ request: StopPlace, day: Int?) async -> MutationResult<GoalNext> {
    let result = await saves.save { [api, cache] in
      await cache.mutate(invalidating: Self.stopDomains) { identity in
        try await api.deferMock(token: identity.bearerToken, request: request, day: day)
      }
    }
    if case .done(let next) = result {
      writings.removeValue(forKey: request)
      show(next, goalID: request.goalID)
    }
    return result
  }

  func skip(_ request: StopPlace, kind: GoalStop.Kind) async -> MutationResult<StopSkip> {
    let owner = cache.session.authenticatedSession
    let result = await saves.save { [api, cache] in
      await cache.mutate(invalidating: Self.stopDomains) { identity in
        try await api.skipStop(token: identity.bearerToken, request: request)
      }
    }

    if case .done(let skip) = result {
      writings[request] = nil
      show(skip.next, goalID: request.goalID)

      skippedLesson =
        skip.skipped && kind == .lesson
        ? owner.map { SkippedLesson(owner: $0, place: request) } : nil
    }

    return result
  }

  /// The skipped lesson for the learner signed in now, while its Undo is offered.
  var undoableSkip: SkippedLesson? {
    guard let skippedLesson, skippedLesson.owner == cache.session.authenticatedSession else {
      return nil
    }

    return skippedLesson
  }

  /// Once the lesson is back, or the learner opens something, the offer is gone.
  func forgetSkip() {
    skippedLesson = nil
  }

  func prepareNext(goalID: String) async -> MutationResult<Void> {
    let result = await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.userSession]) { identity in
        try await api.prepareNext(token: identity.bearerToken, goalID: goalID)
      }
    }

    switch result {
    case .done(let next):
      show(next, goalID: goalID)
      return .done(())
    case .failed(let error):
      return .failed(error)
    case .obsolete:
      return .obsolete
    }
  }

  func stop(blockID: String) -> (stop: GoalStop, request: StopPlace)? {
    guard let view, let stop = view.next.stops.first(where: { $0.blockId == blockID }) else {
      return nil
    }

    return (stop, StopPlace(stop, goalID: view.goal.id))
  }

  /// A link to a study block from outside Today: the stop it serves opens, and a finished one tells
  /// its story again.
  func open(blockID: String) async -> MutationResult<StudyDestination> {
    guard let owner = cache.session.authenticatedSession else { return .obsolete }
    await today.load()
    guard !Task.isCancelled, owner == cache.session.authenticatedSession else { return .obsolete }

    guard let (stop, request) = stop(blockID: blockID) else {
      return .done(.changed(nil))
    }

    if stop.status == .done, let sessionID = stop.sessionId {
      return .done(.blockStory(StudyBlockPlace(sessionID: sessionID, blockID: blockID)))
    }

    return stop.canStart ? await start(request) : .done(.changed(nil))
  }

  func followOutline(
    goalID: String,
    wait: @MainActor () async throws -> Void = { try await Task.sleep(for: .seconds(5)) }
  ) async {
    guard let owner = cache.session.authenticatedSession else { return }
    var since: Date?
    var failures = 0

    while !Task.isCancelled, view?.goal.id == goalID, view?.next.isWriting == true {
      do {
        try await wait()
      } catch {
        return
      }

      guard !Task.isCancelled, owner == cache.session.authenticatedSession,
        view?.goal.id == goalID, view?.next.isWriting == true
      else { return }

      let revision = today.revision

      do {
        // The first read can be from before a task covered Today. Only skip reads after that.
        if let since,
          try await !api.todayChanged(token: owner.bearerToken, goalID: goalID, since: since)
        {
          failures = 0
          continue
        }

        guard !Task.isCancelled, owner == cache.session.authenticatedSession else { return }
        let readAt = Date.now.addingTimeInterval(-PlanStore.clockMargin)
        await today.refresh()
        guard today.revision != revision else { throw APIError.unavailable }
        since = readAt
        failures = 0
      } catch {
        failures += 1
        if failures == 3 {
          guard !Task.isCancelled, owner == cache.session.authenticatedSession,
            today.revision == revision, let view, view.goal.id == goalID, view.next.isWriting
          else { return }
          show(
            .preparing(
              writing: false, exam: view.next.exam, stage: view.next.stage,
              datedMock: view.next.datedMock),
            goalID: goalID)
          return
        }
      }
    }
  }

  /// Only readiness says a lesson stopped, so each is followed until it names no run writing it,
  /// then Today reads what's next again.
  func followWriting(lessonIDs: [String]) async {
    guard let owner = cache.session.authenticatedSession else {
      return
    }

    let api = api

    await withTaskGroup { group in
      for lessonID in lessonIDs {
        group.addTask {
          _ = try? await api.followWriting(
            token: owner.bearerToken, lessonID: lessonID, run: nil, progress: { _, _ in })
          await self.lessonSettled(owner: owner)
        }
      }
    }
  }

  private func lessonSettled(owner: AuthenticatedSession) async {
    guard !Task.isCancelled, owner == cache.session.authenticatedSession else {
      return
    }

    // A read already on its way may predate the lesson's end.
    today.invalidate()
    await today.refresh()
  }

  /// Like every learner's answer here, saved even when Today goes away first (`LearnerSaves`).
  func answer(_ request: TodayView.UploadRequest, sourceID: String) async
    -> MutationResult<UploadAnswer>
  {
    await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.goals]) { identity in
        try await api.answerUploadRequest(
          token: identity.bearerToken, goalID: request.goalId, sourceIDs: [sourceID])
      }
    }
  }

  func dismiss(_ request: TodayView.UploadRequest) async -> MutationResult<Void> {
    await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.goals]) { identity in
        try await api.dismissUploadRequest(token: identity.bearerToken, goalID: request.goalId)
      }
    }
  }

  func followRebuild(goalID: String) async {
    do {
      while view?.goal.id == goalID, view?.rebuild == .preparing {
        try await Task.sleep(for: .seconds(10))
        await today.refresh()
      }
    } catch {
      return
    }

    if view?.goal.id == goalID {
      cache.invalidate([.goals])
    }
  }
}
