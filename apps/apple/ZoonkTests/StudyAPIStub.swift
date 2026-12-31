import XCTest

@testable import Zoonk

/// Core's `learn.json` and `goal-next.json`, as the app reads them.
enum StudyFixtures {
  static func data(_ name: String) throws -> Data {
    try Data(
      contentsOf: testSourceURL().deletingLastPathComponent()
        .appendingPathComponent("../../../packages/core/fixtures/\(name).json"))
  }

  static func learnViews() throws -> [String: LearnView] {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .custom { decoder in
      let value = try decoder.singleValueContainer().decode(String.self)
      return try Date(value, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))
    }
    return try decoder.decode([String: Components.Schemas.Learn].self, from: data("learn"))
      .mapValues { try PracticeJSON.recode($0) }
  }

  static func learn(_ name: String) throws -> LearnView {
    try XCTUnwrap(
      learnViews()[name], name)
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
  AppCache(session: .preview(account: .planTestAccount))
}

/// Answers in the order given; a held call waits for `releaseHeldCall()`.
actor StudyAPIStub: StudyAPIClient {
  private var home: LearnContent
  private var starts: [Result<StopStart, APIError>]
  private let skips: StopSkip?
  private let prepared: GoalNext?
  private let readiness = Components.Schemas.LessonReadiness(
    alternative: nil, generationId: nil, setAside: false, status: .ready)
  private let holdsStarts: Bool
  private var heldCalls: [TestContinuation<Void>] = []
  private var answered = 0
  private(set) var started: [StopPlace] = []
  private(set) var startedAfterWriting: [Bool] = []
  private(set) var skipped: [StopPlace] = []
  private(set) var preparedGoals: [String] = []
  private(set) var learnReads = 0
  private var holdsNextLearnRead = false
  private(set) var learnChecks = 0
  private var failsLearnReads = false
  let heldLearnRead = HeldReply()

  init(
    home: LearnContent = .goalNotActive, starts: [Result<StopStart, APIError>] = [],
    skips: StopSkip? = nil, prepared: GoalNext? = nil, holdsStarts: Bool = false
  ) {
    self.home = home
    self.starts = starts
    self.skips = skips
    self.prepared = prepared
    self.holdsStarts = holdsStarts
  }

  func serve(_ home: LearnContent) {
    failsLearnReads = false
    self.home = home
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

  func skipStop(token: String, request: StopPlace, topic: Bool) async throws -> StopSkip {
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

  func failLearnReads() {
    failsLearnReads = true
  }

  func holdNextLearnRead() {
    holdsNextLearnRead = true
  }

  func learnChanged(token: String, goalID: String, since: Date) async throws -> Bool {
    learnChecks += 1
    if failsLearnReads { throw APIError.network }
    if case .goal(let view) = home { return !view.sessionNext.isWriting }
    return true
  }

  func getStages(token: String, goalID: String) async throws -> Components.Schemas.GoalStages {
    throw APIError.unavailable
  }

  func getStage(token: String, goalID: String, id: Int) async throws -> PickedStage? {
    throw APIError.unavailable
  }

  func getLearn(token: String, timeZone: String) async throws -> LearnContent {
    learnReads += 1
    let served = home

    if failsLearnReads {
      throw APIError.network
    }

    if holdsNextLearnRead {
      holdsNextLearnRead = false
      try await heldLearnRead.wait()
    }

    return served
  }

  func getBlockStory(token: String, block: StudyBlockPlace) async throws -> CompletionStory? {
    nil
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

  func getWeeklyRecap(token: String, goalID: String, day: String) async throws -> WeeklyRecap {
    throw APIError.unavailable
  }

  func getLanguageToday(token: String, goalID: String) async throws -> LanguageTodayView {
    throw APIError.unavailable
  }
}
