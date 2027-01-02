import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class SetupLessonStartTests: XCTestCase {
  func testContinueSavesAfterClosingWithoutOpeningTheReadyLesson() async throws {
    let server = HeldAnswer(asksAboutYou: true)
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

    try await activate(String(localized: "Continue", table: "Onboarding"), in: window)
    try await server.held.waitUntilHeld()
    XCTAssertTrue(router.tasks.isEmpty, "A ready lesson waits for the plan")
    setup.isShown = false
    try await waitForTestCondition("Setup did not close") { spoken(in: window).isEmpty }
    server.held.release()
    try await waitForTestCondition("The answer did not complete") {
      await server.finished && consumed.isInvalidated
    }

    XCTAssertTrue(router.tasks.isEmpty, "A late answer must not open a lesson after setup closes")
  }

  func testStartLessonOneCountsForTheSetupsGoal() async throws {
    let router = AppRouter()
    let dependencies = AppDependencies.hosted(transport: HeldAnswer(asksAboutYou: false))
    try await readsWhatVoiceOverReads()

    let window = try show(
      SetupHost(shown: Shown())
        .environment(PlanStore(api: PlanAPIStub(), cache: dependencies.cache))
        .appDependencies(dependencies)
        .environment(router)
        .zoonkStyles())

    try await activate(String(localized: "Start lesson 1", table: "Onboarding"), in: window)

    // Its start counts for this goal, whichever goal is active.
    XCTAssertEqual(
      router.tasks, [.lesson(lessonId: HeldAnswer.lessonID, goalId: HeldAnswer.goalID)])
  }

  func testARequiredQuestionFoundAfterLessonOneComesBeforeThePlan() async throws {
    let server = HeldAnswer(
      asksAboutYou: false, lessonOne: "done", generationID: #""run""#)
    let plans = PlanAPIStub()
    await plans.setPlan(try goalPlanFixture(notice: "reading"))
    let dependencies = AppDependencies.hosted(transport: server)
    try await readsWhatVoiceOverReads()

    let window = try show(
      SetupHost(shown: Shown())
        .environment(PlanStore(api: plans, cache: dependencies.cache))
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles())

    try await waitForTestCondition("The plan is not awaited") { await plans.calls.changed > 0 }
    await server.askCountry()
    await plans.setPlan(try goalPlanFixture())
    await plans.setChanged(true)

    let question = String(
      localized: "Which country should your lessons be about?", table: "Onboarding")
    try await waitForTestCondition("The question did not come up: \(spoken(in: window))") {
      spoken(in: window).contains(question)
    }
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

private actor HeldAnswer: ClientTransport {
  static let goalID = "00000000-0000-4000-8000-000000000001"
  static let lessonID = "00000000-0000-4000-8000-0000000000f1"

  let held = HeldReply()
  private(set) var finished = false

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "getOnboarding":
      return jsonResponse(onboarding)
    case "answerOnboardingQuestion":
      try await held.wait()
      finished = true
      return jsonResponse(onboarding)
    default:
      throw APIError.network
    }
  }

  private var onboarding: String

  func askCountry() {
    onboarding =
      onboarding
      .replacing(#""required":[]"#, with: #""required":["contentCountry"]"#)
      .replacing(#""steps":["plan"]"#, with: #""steps":["contentCountry","plan"]"#)
  }

  init(asksAboutYou: Bool, lessonOne: String = "ready", generationID: String = "null") {
    let steps = asksAboutYou ? #"["watch","plan"]"# : #"["plan"]"#
    onboarding = #"""
      {"profile":{"memoryEnabled":true,"questions":[{"id":"watch","options":[{"description":null,"id":"documentaries","label":"Documentaries"}],"saved":{"picks":["documentaries"],"studies":[],"text":""},"status":"answered","version":1}]},"bookedExam":false,"contentCountry":{"picked":null,"defaultCountry":{"code":"US","name":"United States"},"suggested":[]},"dateProblem":null,"decidesWhatFollows":[],"examChoices":[],"examDays":null,"examJobs":[],"examSubjects":[],"examWorth":[],"firstLesson":{"id":"00000000-0000-4000-8000-0000000000f1","minutes":4,"status":"\#(lessonOne)","title":"Lesson one"},"generationId":\#(generationID),"goal":{"contentCountry":null,"countryDependent":false,"createdAt":"2026-11-08T00:00:00.000Z","dailyMinutes":15,"details":{},"examBlueprintId":null,"examCountry":null,"examplesCountry":null,"id":"00000000-0000-4000-8000-000000000001","isActive":true,"kind":"learn","language":"en","languageCountry":{"code":"US","name":"United States"},"languageFlag":null,"plan":null,"primaryCourseId":null,"prompt":"Vaccines","readingScript":null,"rebuild":"none","regionChoices":[],"scriptChoices":[],"status":"active","studyDays":[],"suggested":[],"studyTime":null,"targetDate":null,"targetLanguage":null,"targetRegion":null,"timezone":null,"title":"Vaccines","displayName":"Vaccines"},"goalIds":[],"languageAim":null,"planReadiness":{"readingNotice":false,"ready":true},"planRevealed":false,"guide":{"aboutYouQuestions":0,"firstGoal":true,"goalAnswers":[],"lesson":{"hold":null,"preparationMinutes":null,"state":"ready","title":null},"planQuestions":0,"questionsLater":false,"steps":[{"key":"goal","state":"done"},{"key":"personalize","state":"done"},{"key":"lesson","state":"current"},{"key":"plan","state":"todo"}],"testMinutes":null},"required":[],"quickTestMinutes":0,"recommendedMinutes":15,"startsOnRecommended":false,"steps":\#(steps),"timeChoices":[],"canTailor":false}
      """#
  }
}
