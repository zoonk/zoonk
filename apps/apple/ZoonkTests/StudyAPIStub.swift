import XCTest

@testable import Zoonk

/// Core's `today.json` and `goal-next.json`, as the app reads them.
enum StudyFixtures {
  static func data(_ name: String) throws -> Data {
    try Data(
      contentsOf: testSourceURL().deletingLastPathComponent()
        .appendingPathComponent("../../../packages/core/fixtures/\(name).json"))
  }

  static func today(_ name: String) throws -> TodayView {
    try XCTUnwrap(
      JSONDecoder().decode([String: TodayView].self, from: data("today"))[name], name)
  }

  static func next(_ name: String) throws -> GoalNext {
    try XCTUnwrap(
      JSONDecoder().decode([String: GoalNext].self, from: data("goal-next"))[name], name)
  }

  static func study(_ name: String) throws -> StudyNext {
    guard case .study(let study) = try next(name) else { return try XCTUnwrap(nil, name) }
    return study
  }

  static func story(_ name: String) throws -> CompletionStory {
    struct Told: Decodable { let story: CompletionStory? }
    let stories = try JSONDecoder().decode([String: Told].self, from: data("completion-stories"))
    return try XCTUnwrap(stories[name]?.story, name)
  }
}

@MainActor
func signedInCache() -> AppCache {
  AppCache(
    session: .preview(
      account: CurrentAccount(
        account: AccountAccess(
          deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
        user: AccountUser(
          email: "learner@zoonk.test", id: "study-test-user",
          image: nil, name: "Learner", username: "learner"))))
}

/// Answers in the order given; a held call waits for `releaseHeldCall()`.
actor StudyAPIStub: StudyAPIClient {
  private var today: TodayContent
  private var starts: [Result<StopStart, APIError>]
  private let skips: StopSkip?
  private let prepared: GoalNext?
  private let blockStory: CompletionStory?
  private let readiness: Components.Schemas.LessonReadiness
  private let holdsStarts: Bool
  private var heldCalls: [TestContinuation<Void>] = []
  private var answered = 0
  private(set) var started: [StopPlace] = []
  private(set) var startedAfterWriting: [Bool] = []
  private(set) var skipped: [StopPlace] = []
  private(set) var preparedGoals: [String] = []
  private(set) var blockStoryReads: [StudyBlockPlace] = []
  private(set) var todayReads = 0
  private var holdsNextTodayRead = false
  private(set) var todayChecks = 0
  private var failsTodayReads = false
  private var heldTodayRead: TestContinuation<Void>?
  private var todayReadWaiter: TestContinuation<Void>?

  init(
    today: TodayContent = .goalNotActive, starts: [Result<StopStart, APIError>] = [],
    skips: StopSkip? = nil, prepared: GoalNext? = nil, blockStory: CompletionStory? = nil,
    readiness: Components.Schemas.LessonReadiness = .init(
      alternative: nil, generationId: nil, kind: .lesson, setAside: false, status: .ready),
    holdsStarts: Bool = false
  ) {
    self.today = today
    self.starts = starts
    self.skips = skips
    self.prepared = prepared
    self.blockStory = blockStory
    self.readiness = readiness
    self.holdsStarts = holdsStarts
  }

  func serve(_ today: TodayContent) {
    failsTodayReads = false
    self.today = today
  }

  private var heldCallCount: Int { heldCalls.count }

  func waitForHeldCall(file: StaticString = #filePath, line: UInt = #line) async throws {
    try await waitForTestCondition(
      "Study API never received the held call", file: file, line: line
    ) {
      await self.heldCallCount >= 1
    }
  }

  /// The first call still held goes on.
  func releaseHeldCall(file: StaticString = #filePath, line: UInt = #line) async {
    guard !heldCalls.isEmpty else { return }
    let before = answered
    heldCalls.removeFirst().resume()
    _ = try? await waitForTestCondition("The released start did not finish", file: file, line: line)
    {
      await self.answered > before
    }
  }

  func startStop(token: String, request: StopPlace, afterWriting: Bool) async throws -> StopStart {
    started.append(request)
    startedAfterWriting.append(afterWriting)
    defer { answered += 1 }

    if holdsStarts {
      await withTestVoidContinuation { heldCalls.append($0) }
    }

    guard !starts.isEmpty else { throw APIError.unavailable }
    return try starts.removeFirst().get()
  }

  func deferMock(token: String, request: StopPlace, day: Int?) async throws -> GoalNext {
    guard let prepared else { throw APIError.unavailable }
    return prepared
  }

  func skipStop(token: String, request: StopPlace) async throws -> StopSkip {
    skipped.append(request)
    guard let skips else { throw APIError.unavailable }
    return skips
  }

  func prepareNext(token: String, goalID: String) async throws -> GoalNext {
    preparedGoals.append(goalID)
    guard let prepared else { throw APIError.unavailable }
    return prepared
  }

  func followStopRun(token: String, run: String, progress: @escaping RunProgress) async throws {}

  func failTodayReads() {
    failsTodayReads = true
  }

  func holdNextTodayRead() {
    holdsNextTodayRead = true
  }

  func waitForHeldTodayRead(file: StaticString = #filePath, line: UInt = #line) async {
    guard heldTodayRead == nil else {
      return
    }

    await withTestVoidContinuation(file: file, line: line) { todayReadWaiter = $0 }
  }

  func releaseTodayRead() {
    heldTodayRead?.resume()
    heldTodayRead = nil
  }

  func todayChanged(token: String, goalID: String, since: Date) async throws -> Bool {
    todayChecks += 1
    if failsTodayReads { throw APIError.network }
    if case .goal(let view) = today { return !view.next.isWriting }
    return true
  }

  func getToday(token: String, timeZone: String) async throws -> TodayContent {
    todayReads += 1
    let served = today

    if failsTodayReads {
      throw APIError.network
    }

    if holdsNextTodayRead {
      holdsNextTodayRead = false

      await withTestVoidContinuation { continuation in
        heldTodayRead = continuation
        todayReadWaiter?.resume()
        todayReadWaiter = nil
      }
    }

    return served
  }

  func getBlockStory(token: String, block: StudyBlockPlace) async throws -> CompletionStory? {
    blockStoryReads.append(block)
    return blockStory
  }

  func lessonReadiness(token: String, lessonID: String) async throws
    -> Components.Schemas.LessonReadiness
  { readiness }

  func followWriting(
    token: String, lessonID: String, run: String?, progress: @escaping RunProgress
  ) async throws -> Components.Schemas.LessonReadiness { readiness }

  func startWriting(token: String, blockID: String) async throws -> WritingStart {
    .ready(admissionId: "admission-\(blockID)")
  }

  func answerUploadRequest(token: String, goalID: String, sourceIDs: [String]) async throws
    -> UploadAnswer
  { .answered }
  func dismissUploadRequest(token: String, goalID: String) async throws {}

  func markMilestoneShown(token: String, milestoneID: String) async throws {}

  func getWeeklyRecap(token: String, goalID: String?) async throws -> WeeklyRecap {
    throw APIError.unavailable
  }

  func getLanguageToday(token: String, goalID: String) async throws -> LanguageTodayView {
    throw APIError.unavailable
  }
}
