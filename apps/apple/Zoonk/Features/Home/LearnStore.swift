import Foundation
import Observation

/// Reading Learn never writes: a set and the day's record open with the learner's tap (a POST).
@MainActor
@Observable
final class LearnStore {
  let learn: Resource<LearnContent>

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
    learn = cache.resource(
      audience: .signedIn,
      domains: [
        .allowance, .goals, .learningProfile, .pageMission, .userProgress, .userSession,
        .userSubscription,
      ]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.getLearn(
        token: session.bearerToken, timeZone: TimeZone.current.identifier)
    }
  }

  /// The onboarding missions a write answered with, on Learn at once. The write that ended the last
  /// of them says nothing more of them, so Learn says the daily ones come tomorrow.
  func show(_ missions: OnboardingMissions?) {
    learn.update { content in
      guard case .goal(var view) = content else { return content }

      if view.onboardingMissions != nil, missions?.areOver != false {
        view.dailyMissionsTomorrow = true
      }

      view.onboardingMissions = missions
      return .goal(view)
    }
  }

  func hidePageMission() {
    guard view?.pageMission != nil else { return }
    learn.update { content in
      guard case .goal(var view) = content else { return content }
      view.pageMission = nil
      return .goal(view)
    }
  }

  func languageToday(goalID: String) -> Resource<LanguageTodayView> {
    languageTodays.kept(goalID) {
      cache.resource(
        audience: .signedIn, domains: [.goals, .userProgress, .userSession, .userSubscription]
      ) { [api] session in
        guard let session else {
          return nil
        }

        return try await api.getLanguageToday(token: session.bearerToken, goalID: goalID)
      }
    }
  }

  private struct StageKey: Hashable {
    let goalID: String
    let id: Int
  }

  @ObservationIgnored private var lists: [String: Resource<Components.Schemas.GoalStages>] = [:]
  @ObservationIgnored private var picks: [StageKey: Resource<PickedStage>] = [:]

  func stages(goalID: String) -> Resource<Components.Schemas.GoalStages> {
    lists.kept(goalID) {
      cache.resource(
        audience: .signedIn, domains: Self.stopDomains.union([.learnerModel, .userSubscription]),
        maxAge: PlanStore.planCheckAge
      ) {
        [api] session in
        guard let session else { return nil }
        return try await api.getStages(token: session.bearerToken, goalID: goalID)
      }
    }
  }

  func stage(goalID: String, id: Int) -> Resource<PickedStage> {
    picks.kept(StageKey(goalID: goalID, id: id)) {
      cache.resource(audience: .signedIn, domains: Self.stopDomains.union([.userSubscription])) {
        [api] session in
        guard let session else { return nil }
        return try await api.getStage(token: session.bearerToken, goalID: goalID, id: id)
      }
    }
  }

  var view: LearnView? {
    guard case .goal(let view) = learn.value else {
      return nil
    }

    return view
  }

  /// Search can start a step missing from Learn's cached block. A skip or a changed plan
  /// already supplied what comes next, even while the rest of Learn refreshes.
  func sessionState(for place: StopPlace?) -> LoadState<LearnContent> {
    guard let place else { return learn.state }
    if var view, view.goal.id == place.goalID,
      view.sessionNext.open?.startableStop(place.stopKey) == nil,
      let stage = picks.lazy.compactMap({ key, read in
        key.goalID == place.goalID ? read.value?.stage : nil
      }).first(where: { $0.stops.contains { $0.key == place.stopKey && $0.canStart } })
    {
      view.sessionUpdate = .study(
        StudyNext(
          block: StudyBlock(stops: stage.stops, subject: stage.subject, title: stage.title),
          datedMock: nil, mistakes: nil, exam: view.countdown, following: nil,
          nextKey: place.stopKey, returning: nil, review: nil))
      return .loaded(.goal(view))
    }
    guard writing(place) != nil else { return learn.state }
    guard let view, view.goal.id == place.goalID,
      view.sessionNext.open?.startableStop(place.stopKey) != nil
    else { return learn.freshState }
    return learn.state
  }

  func show(_ next: GoalNext, goalID: String) {
    learn.update { content in
      guard case .goal(var view) = content, view.goal.id == goalID else {
        return content
      }

      view.sessionUpdate = next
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

  func skip(
    _ request: StopPlace, kind: GoalStop.Kind, topic: Bool = false
  ) async -> MutationResult<StopSkip> {
    let owner = cache.session.authenticatedSession
    let result = await saves.save { [api, cache] in
      await cache.mutate(invalidating: Self.stopDomains) { identity in
        try await api.skipStop(token: identity.bearerToken, request: request, topic: topic)
      }
    }

    if case .done(let skip) = result {
      writings[request] = nil
      show(skip.next, goalID: request.goalID)

      skippedLesson =
        skip.skipped && kind == .lesson
        ? owner.map { SkippedLesson(owner: $0, place: request, topic: topic) } : nil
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

    return result.map { show($0, goalID: goalID) }
  }

  func stop(blockID: String) -> (stop: GoalStop, request: StopPlace)? {
    stop { $0.blockId == blockID }
  }

  func stop(where matches: (GoalStop) -> Bool) -> (stop: GoalStop, request: StopPlace)? {
    guard let view, let stop = view.sessionNext.stops.first(where: matches) else { return nil }

    return (stop, StopPlace(stop, goalID: view.goal.id))
  }

  /// A link to a study block from outside Learn: the stop it serves opens, and a finished one tells
  /// its story again.
  func open(blockID: String) async -> MutationResult<StudyDestination> {
    guard let owner = cache.session.authenticatedSession else { return .obsolete }
    await learn.load()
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

    while !Task.isCancelled, view?.goal.id == goalID, view?.sessionNext.isWriting == true {
      do {
        try await wait()
      } catch {
        return
      }

      guard !Task.isCancelled, owner == cache.session.authenticatedSession,
        view?.goal.id == goalID, view?.sessionNext.isWriting == true
      else { return }

      let revision = learn.revision

      do {
        // The first read can be from before a task covered Learn. Only skip reads after that.
        if let since,
          try await !api.learnChanged(token: owner.bearerToken, goalID: goalID, since: since)
        {
          failures = 0
          continue
        }

        guard !Task.isCancelled, owner == cache.session.authenticatedSession else { return }
        let readAt = Date.now.addingTimeInterval(-PlanStore.clockMargin)
        await learn.refresh()
        guard learn.revision != revision else { throw APIError.unavailable }
        since = readAt
        failures = 0
      } catch {
        failures += 1
        if failures == 3 {
          guard !Task.isCancelled, owner == cache.session.authenticatedSession,
            learn.revision == revision, let view, view.goal.id == goalID, view.sessionNext.isWriting
          else { return }
          show(
            .preparing(
              writing: false, exam: view.sessionNext.exam, stage: view.sessionNext.stage,
              datedMock: view.sessionNext.datedMock, mistakes: view.sessionNext.mistakes),
            goalID: goalID)
          return
        }
      }
    }
  }

  /// Only readiness says a lesson stopped, so each is followed until it names no run writing it,
  /// then Learn reads what's next again.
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
    learn.invalidate()
    await learn.refresh()
  }

  /// Like every learner's answer here, saved even when Learn goes away first (`LearnerSaves`).
  func answer(_ request: LearnView.UploadRequest, sourceID: String) async
    -> MutationResult<UploadAnswer>
  {
    await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.goals]) { identity in
        try await api.answerUploadRequest(
          token: identity.bearerToken, goalID: request.goalId, sourceIDs: [sourceID])
      }
    }
  }

  func dismiss(_ request: LearnView.UploadRequest) async -> MutationResult<Void> {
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
        await learn.refresh()
      }
    } catch {
      return
    }

    if view?.goal.id == goalID {
      cache.invalidate([.goals])
    }
  }
}
