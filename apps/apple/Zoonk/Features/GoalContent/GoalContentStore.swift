import Foundation
import Observation

struct ChapterLessonChange: Decodable, Equatable, Sendable {
  enum Kind: String, Decodable, Sendable { case add, undo }
  enum Placement: String, Decodable, Sendable { case chapter, plan }
  let count: Int
  let kind: Kind
  let placement: Placement
  let quote: String
}

struct GoalChapter: Decodable, Equatable, Sendable {
  struct Chapter: Decodable, Equatable, Sendable {
    let chapterId: String
    let position: Int
    let state: String
    let title: String
  }

  struct Lesson: Decodable, Equatable, Identifiable, Sendable {
    enum State: String, Decodable, Sendable {
      case done
      case next
      case upcoming
    }

    /// Where the learner's plan has the lesson; every lesson is `planned` when the plan holds the
    /// whole chapter or the goal has no plan.
    enum Plan: String, Decodable, Sendable {
      /// Counts in the Plan's chapter row.
      case planned
      /// Left out by the plan; the learner can still study it.
      case notPlanned
    }

    /// On a narrow goal: what the lesson's skill settles in the learner's question, set by the
    /// server on the first lesson of a skill the learner hasn't finished.
    let goalConnection: String?
    let lessonId: String
    let minutes: Int
    let plan: Plan
    let state: State
    let title: String

    var id: String { lessonId }
  }

  /// What closes a run of the chapter's lessons on the plan's path, after the lesson it follows.
  struct Closer: Decodable, Equatable, Sendable {
    let afterLessonId: String
    let kind: PathStageEnd.Kind
    let state: PathStageEnd.State
  }

  struct Mistakes: Decodable, Equatable, Sendable {
    let open: Int
  }

  struct Skill: Decodable, Equatable, Identifiable, Sendable {
    enum State: String, Decodable, Sendable {
      case learning
      case mastered
      case new
      case solid
    }

    let fading: Bool
    let name: String
    let skillId: String
    let state: State

    var id: String { skillId }
  }

  struct Summary: Decodable, Equatable, Identifiable, Sendable {
    let ideas: [String]
    let lessonId: String
    let title: String

    var id: String { lessonId }
  }

  struct TestOut: Decodable, Equatable, Sendable {
    let available: Bool
  }

  let chapter: Chapter
  /// Each block's practice, or the Trickster where the stage ends, in the plan's order.
  let closers: [Closer]
  var lessonChange: ChapterLessonChange?
  let lessons: [Lesson]
  let mistakes: Mistakes
  /// The plan's next chapter after this one, which a finished chapter offers.
  let nextChapterId: String?
  let skills: [Skill]
  let summaries: [Summary]
  let testOut: TestOut

  func nextPlannedLesson(after lessonID: String) -> Lesson? {
    guard let index = lessons.firstIndex(where: { $0.lessonId == lessonID }),
      lessons[index].plan != .notPlanned
    else { return nil }

    return lessons.dropFirst(index + 1).first { $0.plan == .planned && $0.state != .done }
  }
}

enum AreaPracticeOutcome: Equatable, Sendable {
  case nothingToPractice
  case opened(AppRoute)
}

private struct AreaPracticeBlock: Decodable {
  struct Block: Decodable {
    let id: String
    let kind: String
    let lessonId: String?
  }

  let block: Block
  let sessionId: String
}

@MainActor
@Observable
final class GoalContentStore {
  @ObservationIgnored private let saves: LearnerSaves
  @ObservationIgnored private let api: GoalContentAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private var chapters: [String: Resource<GoalChapter>] = [:]
  @ObservationIgnored private var units: [String: Resource<LanguageUnit>] = [:]

  init(api: GoalContentAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
  }

  func chapter(goalId: String, chapterId: String) -> Resource<GoalChapter> {
    let key = "\(goalId):\(chapterId)"

    if let chapter = chapters[key] {
      return chapter
    }

    let api = api
    let chapter: Resource<GoalChapter> = cache.resource(
      audience: .signedIn, domains: [.goals, .learnerModel, .userProgress, .userSubscription]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.chapter(
        token: session.bearerToken, goalId: goalId, chapterId: chapterId)
    }

    chapters[key] = chapter
    return chapter
  }

  func unit(goalId: String?, chapterId: String) -> Resource<LanguageUnit> {
    let key = "\(goalId ?? ""):\(chapterId)"

    if let unit = units[key] {
      return unit
    }

    let api = api
    let unit: Resource<LanguageUnit> = cache.resource(
      audience: .signedIn, domains: [.goals, .learnerModel, .userProgress, .userSubscription]
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.unit(token: session.bearerToken, goalId: goalId, chapterId: chapterId)
    }

    units[key] = unit
    return unit
  }

  func changeLessons(goalId: String, chapterId: String, quote: String) async -> MutationResult<Bool>
  {
    await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.goals, .learnerModel]) { identity in
        try await api.changeLessons(
          token: identity.bearerToken, goalId: goalId, chapterId: chapterId, quote: quote)
      }
    }
  }

  func practice(goalId: String, areaId: String) async -> MutationResult<AreaPracticeOutcome> {
    let result = await cache.mutate { identity in
      try await api.practice(token: identity.bearerToken, goalId: goalId, areaId: areaId)
    }

    if case .done(.opened) = result {
      cache.invalidate([.userProgress])
    }

    return result
  }
}

struct GoalContentAPI: Sendable {
  let clients: APIClientFactory

  func chapter(token: String, goalId: String, chapterId: String) async throws -> GoalChapter {
    try await clients.perform(token: token) { client in
      switch try await client.getGoalChapter(path: .init(goalId: goalId, chapterId: chapterId)) {
      case .ok(let response): return try PracticeJSON.recode(try response.body.json)
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func changeLessons(token: String, goalId: String, chapterId: String, quote: String) async throws
    -> Bool
  {
    try await clients.perform(token: token) { client in
      switch try await client.changeChapterLessons(
        path: .init(goalId: goalId), body: .json(.init(chapterId: chapterId, quote: quote)))
      {
      case .noContent: return true
      case .conflict: return false
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func practice(token: String, goalId: String, areaId: String) async throws -> AreaPracticeOutcome {
    try await clients.perform(token: token) { client in
      switch try await client.createAreaPractice(
        path: .init(goalId: goalId),
        body: .json(.init(areaId: areaId, timeZone: TimeZone.current.identifier)))
      {
      case .created(let response):
        let added: AreaPracticeBlock = try PracticeJSON.recode(try response.body.json)

        if added.block.kind == "learn", let lessonId = added.block.lessonId {
          return .opened(.lesson(lessonId: lessonId, sessionId: added.sessionId))
        }

        return .opened(.questionBlock(sessionId: added.sessionId, blockId: added.block.id))
      case .unprocessableContent: return .nothingToPractice
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}
