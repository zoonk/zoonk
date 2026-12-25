import XCTest

@testable import ZoonkCore

@MainActor
final class ProgressStoreTests: XCTestCase {
  func testActivityIsReusedUntilProgressChanges() async {
    let session = SessionStore.preview(account: .testFixture)
    let cache = AppCache(session: session)
    let store = ProgressStore(
      api: ProgressAPIStub(activityResults: [.success(.emptyTestFixture), .success(.testFixture)]),
      cache: cache)

    await store.activity.load()
    await store.activity.load()
    XCTAssertEqual(store.activity.state, .loaded(.emptyTestFixture))

    cache.invalidate([.userProgress])
    await store.activity.load()
    XCTAssertEqual(store.activity.state, .loaded(.testFixture))
  }
}

private actor ProgressAPIStub: ProgressAPIClient {
  private var activityResults: [Result<ActivityProgress, Error>]

  init(activityResults: [Result<ActivityProgress, Error>]) {
    self.activityResults = activityResults
  }

  func getActivity(token: String) async throws -> ActivityProgress {
    guard !activityResults.isEmpty else {
      throw APIError.unavailable
    }

    return try activityResults.removeFirst().get()
  }

  func getEnergy(token: String) async throws -> EnergyProgress? {
    throw APIError.unavailable
  }

  func getLevel(token: String) async throws -> LevelProgress? {
    throw APIError.unavailable
  }

  func getScore(token: String) async throws -> ScoreProgress? {
    throw APIError.unavailable
  }

  func getScorePatterns(token: String) async throws -> ScorePatterns? {
    throw APIError.unavailable
  }
}

extension ActivityProgress {
  fileprivate static let emptyTestFixture = ActivityProgress(
    days: [],
    summary: ActivitySummary(learningDays: 0, totalLearningSeconds: 0, totalLessonCompletions: 0))

  fileprivate static let testFixture = ActivityProgress(
    days: [
      ActivityProgressDay(
        date: ProgressDate("2026-08-20")!, lessonCompletions: 3, timeSpentSeconds: 600)
    ],
    summary: ActivitySummary(
      learningDays: 12, totalLearningSeconds: 7_200, totalLessonCompletions: 24))
}
