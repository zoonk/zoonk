import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class SetupLessonStartTests: XCTestCase {
  func testContinueSavesAfterClosingWithoutOpeningTheReadyLesson() async throws {
    let server = HeldAnswer()
    let router = AppRouter()
    let dependencies = AppDependencies.hosted(transport: server)
    let consumed = dependencies.cache.resource(audience: .signedIn, domains: [.goals]) { _ in 1 }
    await consumed.load()
    let setup = Shown()
    try await readsWhatVoiceOverReads()

    let window = try show(
      SetupHost(shown: setup)
        .appDependencies(dependencies)
        .environment(router)
        .zoonkStyles())

    // Lesson 1 ready leaves Start alone in the bar until the learner answers the question here,
    // which brings back its own Continue.
    try await activate("Documentaries", in: window)
    try await activate("Documentaries", in: window)
    try await activate(String(localized: "Continue", table: "Onboarding"), in: window)
    try await waitForTestCondition("The answer never went out") { await server.isAnswering }
    XCTAssertTrue(router.tasks.isEmpty, "A ready lesson waits for the plan")
    setup.isShown = false
    try await waitForTestCondition("Setup did not close") { spoken(in: window).isEmpty }
    await server.release()
    try await waitForTestCondition("The answer did not complete") {
      await server.finished && consumed.isInvalidated
    }

    XCTAssertTrue(router.tasks.isEmpty, "A late answer must not open a lesson after setup closes")
  }

  func testStartLessonOneCountsForTheSetupsGoal() async throws {
    let router = AppRouter()
    try await readsWhatVoiceOverReads()

    let window = try show(
      SetupHost(shown: Shown())
        .appDependencies(.hosted(transport: HeldAnswer()))
        .environment(router)
        .zoonkStyles())

    try await activate(String(localized: "Start lesson 1", table: "Onboarding"), in: window)

    // Its start counts for this goal, whichever goal is active.
    XCTAssertEqual(
      router.tasks, [.lesson(lessonId: HeldAnswer.lessonID, goalId: HeldAnswer.goalID)])
  }
}

@MainActor
@Observable
private final class Shown {
  var isShown = true
}

private struct SetupHost: View {
  let shown: Shown

  var body: some View {
    if shown.isShown {
      NavigationStack {
        GoalSetupContent(goalID: HeldAnswer.goalID)
      }
    }
  }
}

/// Setup on an About you question with lesson 1 ready; its answer waits for `release()`.
private actor HeldAnswer: ClientTransport {
  static let goalID = "00000000-0000-4000-8000-000000000001"
  static let lessonID = "00000000-0000-4000-8000-0000000000f1"

  private var held: TestContinuation<Void>?
  private(set) var finished = false

  var isAnswering: Bool { held != nil }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "getOnboarding":
      return Self.json(Self.onboarding)
    case "answerOnboardingQuestion":
      await withTestVoidContinuation { held = $0 }
      finished = true
      return Self.json(Self.onboarding)
    default:
      throw APIError.network
    }
  }

  func release() {
    held?.resume()
    held = nil
  }

  private static func json(_ text: String) -> (HTTPResponse, HTTPBody?) {
    (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(text)
    )
  }

  private static let onboarding = #"""
    {"profile":{"memoryEnabled":true,"questions":[{"id":"watch","options":[{"description":null,"id":"documentaries","label":"Documentaries"}],"saved":{"picks":["documentaries"],"studies":[],"text":""},"status":"answered","version":1}]},"bookedExam":false,"contentCountry":{"picked":null,"defaultCountry":{"code":"US","name":"United States"},"suggested":[]},"dateProblem":null,"decidesWhatFollows":[],"examChoices":[],"examDays":null,"examSubjects":[],"firstLesson":{"id":"00000000-0000-4000-8000-0000000000f1","minutes":4,"status":"ready","title":"Lesson one"},"followUps":[],"generationId":null,"goal":{"contentCountry":null,"countryDependent":false,"createdAt":"2026-11-08T00:00:00.000Z","dailyMinutes":15,"details":{},"examBlueprintId":null,"examCountry":null,"examplesCountry":null,"id":"00000000-0000-4000-8000-000000000001","isActive":true,"kind":"learn","language":"en","languageCountry":{"code":"US","name":"United States"},"languageFlag":null,"plan":null,"primaryCourseId":null,"prompt":"Vaccines","readingScript":null,"rebuild":"none","regionChoices":[],"scriptChoices":[],"status":"active","studyDays":[],"suggested":[],"studyTime":null,"targetDate":null,"targetLanguage":null,"targetRegion":null,"timezone":null,"title":"Vaccines","displayName":"Vaccines"},"goalIds":[],"languageAim":null,"planReadiness":{"readingNotice":false,"ready":false},"planRevealed":false,"guide":{"aboutYouQuestions":0,"firstGoal":true,"goalAnswers":[],"lesson":{"preparationMinutes":null,"state":"ready","title":null},"planQuestions":0,"questionsLater":false,"steps":[{"key":"goal","state":"done"},{"key":"personalize","state":"done"},{"key":"lesson","state":"current"},{"key":"plan","state":"todo"}],"testMinutes":null},"required":[],"quickTestMinutes":0,"recommendedMinutes":15,"startsOnRecommended":false,"steps":["watch"],"timeChoices":[],"canTailor":false}
    """#
}
