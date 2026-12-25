import Foundation
import Observation

@MainActor
@Observable
final class StudySessionStore {
  @ObservationIgnored private let api: any StudyAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let today: TodayStore
  @ObservationIgnored private var blockStories: [StudyBlockPlace: Resource<CompletionStory>] = [:]
  @ObservationIgnored private var recaps: [String: Resource<WeeklyRecap>] = [:]

  init(api: any StudyAPIClient, cache: AppCache, today: TodayStore) {
    self.api = api
    self.cache = cache
    self.today = today
  }

  func blockStory(_ block: StudyBlockPlace) -> Resource<CompletionStory> {
    if let resource = blockStories[block] {
      return resource
    }

    let resource: Resource<CompletionStory> = cache.resource(audience: .signedIn) { [api] session in
      guard let session else { return nil }
      return try await api.getBlockStory(token: session.bearerToken, block: block)
    }

    blockStories[block] = resource
    return resource
  }

  /// The week that holds `day`, as studied in the goal.
  func weeklyRecap(goalID: String, day: String) -> Resource<WeeklyRecap> {
    let key = "\(goalID) \(day)"

    if let resource = recaps[key] {
      return resource
    }

    let resource: Resource<WeeklyRecap> = cache.resource(
      audience: .signedIn, domains: [.userProgress, .userSession]
    ) { [api] session in
      guard let session else {
        return nil
      }

      return try await api.getWeeklyRecap(token: session.bearerToken, goalID: goalID, day: day)
    }

    recaps[key] = resource
    return resource
  }

  /// Today shows what the finished block says comes next at once, instead of the set as it was until
  /// it's read again.
  func finished(_ moment: BlockMoment) {
    if let goalID = moment.goalId, let next = moment.goalNext {
      today.show(next, goalID: goalID)
    }
  }

  /// A failed mark only means the milestone's screen may show again.
  func markShown(_ milestone: Milestone) async {
    _ = await cache.mutate { identity in
      try await api.markMilestoneShown(token: identity.bearerToken, milestoneID: milestone.id)
    }
  }

  /// Nil when it couldn't be read, or was answered after its learner signed out.
  func lessonReadiness(lessonID: String) async -> Components.Schemas.LessonReadiness? {
    await read { token in
      try await api.lessonReadiness(token: token, lessonID: lessonID)
    }
  }

  /// How the lesson stands once readiness names no run writing it.
  func followWriting(lessonID: String, run: String?, progress: @escaping RunProgress) async
    -> Components.Schemas.LessonReadiness?
  {
    await read { token in
      try await api.followWriting(token: token, lessonID: lessonID, run: run, progress: progress)
    }
  }

  /// How the run writing a stop's questions or prompt ended; nil when its updates were lost, since
  /// it may still be writing.
  func followStopRun(_ run: String, progress: @escaping RunProgress) async -> StopRunEnd? {
    guard let owner = cache.session.authenticatedSession else { return .written }

    do {
      try await api.followStopRun(token: owner.bearerToken, run: run, progress: progress)
      return .written
    } catch {
      return GenerationStopped.endsRun(error) ? .stopped : nil
    }
  }

  func lessonChanged() {
    cache.invalidate([.userSession])
  }

  private func read(
    _ readiness: (_ token: String) async throws -> Components.Schemas.LessonReadiness
  ) async -> Components.Schemas.LessonReadiness? {
    guard let owner = cache.session.authenticatedSession else {
      return nil
    }

    do {
      let lesson = try await readiness(owner.bearerToken)
      return owner == cache.session.authenticatedSession ? lesson : nil
    } catch APIError.unauthorized {
      await cache.session.expire(owner)
      return nil
    } catch APIError.notFound {
      // A lesson that's gone is one nothing writes, so nobody waits on it.
      return Components.Schemas.LessonReadiness(
        alternative: nil, generationId: nil, setAside: false, status: .notStarted)
    } catch {
      return nil
    }
  }
}
