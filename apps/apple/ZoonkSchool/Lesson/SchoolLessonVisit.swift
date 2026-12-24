import SwiftUI

/// One student's visit to the lesson their class was given, on the school's own record: nothing here
/// leads to an account, and what a child does is told to nobody else.
@MainActor
final class SchoolLessonVisit: LessonServices {
  private let given: GivenLesson
  private let api: SchoolLessonAPI
  private let cache: SchoolCache
  private(set) var learnerID: String?

  init(given: GivenLesson, api: SchoolLessonAPI, cache: SchoolCache) {
    self.given = given
    self.api = api
    self.cache = cache
  }

  /// The lesson as the student opens it, read before they press anything.
  func lesson() -> Resource<LessonLoad> {
    cache.resource(audience: .signedIn, domains: [.lessonProgress(given.lessonID)]) {
      [weak self, api, given] session in
      let seen = try await api.lesson(given, token: session?.bearerToken)
      self?.learnerID = seen.learnerID
      return .ready(seen.lesson)
    }
  }

  var session: LessonSession? {
    cache.session.authenticatedSession.map { LessonSession(id: $0.bearerToken) }
  }

  var isRestoringSession: Bool { false }
  var asksForSessionFirst: Bool { false }

  func runRequested() {}
  func openRun() async -> LessonRunOpening { .open }
  func cancelRunOpening() {}

  func start(runID: String?, for session: LessonSession?) async
    -> MutationResult<LessonStartOutcome>
  {
    await write(for: session) { [api, given] in try await api.start(given, token: $0) }
  }

  func check(_ check: LessonCheck, for session: LessonSession?) async
    -> MutationResult<LessonCheckOutcome>
  {
    await write(for: session) { [api] in try await api.check(check, token: $0) }
  }

  func keepPlace(
    _ input: Components.Schemas.LessonPlaceInput, for session: LessonSession?
  ) async -> MutationResult<Bool> {
    await write(for: session) { [api, given] in
      try await api.keepPlace(input, of: given, token: $0)
    }
  }

  func updateClock(
    _ input: Components.Schemas.LessonClockInput, for session: LessonSession?
  ) async -> MutationResult<Bool> {
    await write(for: session) { [api] in try await api.keepClock(input, token: $0) }
  }

  func complete(_ completion: LessonCompletion, for session: LessonSession?) async
    -> MutationResult<LessonCompletionOutcome>
  {
    await write(for: session, invalidating: [.lessonProgress(given.lessonID)]) { [api, given] in
      try await api.finish(completion, of: given, token: $0)
    }
  }

  func completed(_ summary: LessonCompletionSummary, for session: LessonSession?) async {}

  /// The school decides what a model may do with a child's work; none of it is on this phone yet.
  var help: LessonHelp { [] }

  func hint(stepID: String, request: CodeHintRequest, for session: LessonSession?) async
    -> MutationResult<CodeHintOutcome>
  { .obsolete }

  func explainAnswer(stepID: String, answer: String, for session: LessonSession?) async
    -> MutationResult<AnswerExplanationOutcome>
  { .obsolete }

  func uploadSketch(_ photo: UIImage, stepID: String, runID: String, for session: LessonSession?)
    async -> ActivityAnswer?
  { nil }

  func exampleLine(stepID: String, for session: LessonSession) async -> String? { nil }
  func writeExampleLines(stepID: String, for session: LessonSession?) async {}

  /// A class is only ever given a lesson that's written.
  func followUnwritten(
    _ outline: LessonOutline, refreshed: Bool, for session: LessonSession?,
    show: @MainActor () -> Void
  ) async -> LessonUnwritten { .failed }

  func soundsEnabled() async -> Bool { true }
  /// A tablet goes from hand to hand, so the switch holds for this visit.
  func saveSounds(_ enabled: Bool) async -> Bool { true }
  func saveReadingScript(_ script: ReadingScript, language: String) async -> Bool { false }

  func track(_ event: LessonEvent) {}

  private func write<Value: Sendable>(
    for session: LessonSession?, invalidating domains: Set<DataDomain> = [],
    _ operation: (String) async throws -> Value
  ) async -> MutationResult<Value> {
    await cache.mutate(invalidating: domains) { identity in
      guard identity.bearerToken == session?.id else {
        throw CancellationError()
      }

      return try await operation(identity.bearerToken)
    }
  }
}
