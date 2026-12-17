import XCTest

@testable import Zoonk

/// Main's `setup-wait.test.ts`: what setup offers while lesson 1 and the plan are on their way. A
/// wrong pick starts a stopped lesson, hides a ready one or holds a learner on a finished plan.
final class SetupWaitTests: XCTestCase {
  private let building = SetupWait.PlanReadiness(readingNotice: false, ready: false)
  private let reading = SetupWait.PlanReadiness(readingNotice: true, ready: true)
  private let ready = SetupWait.PlanReadiness(readingNotice: false, ready: true)

  private func lesson(_ status: Components.Schemas.OnboardingFirstLesson.StatusPayload)
    -> GenerationWait.FirstLesson
  {
    GenerationWait.FirstLesson(.init(id: "lesson", minutes: 4, status: status, title: "Dawn"))
  }

  private func wait(
    _ firstLesson: GenerationWait.FirstLesson? = nil, plan: SetupWait.PlanReadiness? = nil,
    stop: GenerationFailure? = nil, tailor: Bool = false
  ) -> SetupWait {
    SetupWait(firstLesson: firstLesson, plan: plan ?? building, stop: stop, tailor: tailor)
  }

  func testWaitsForLessonOneFirstSayingWhatItsBuildIsOn() {
    XCTAssertEqual(wait(), .lesson(.preparing))
    XCTAssertEqual(
      wait(plan: SetupWait.PlanReadiness(readingNotice: true, ready: false)), .lesson(.notice))
    XCTAssertEqual(wait(lesson(.writing)), .lesson(.writing))
  }

  func testOffersAReadyLessonOneEvenWhenTheBuildStoppedOrFinished() {
    let firstLesson = lesson(.ready)

    XCTAssertEqual(wait(firstLesson, stop: .generation), .lessonReady(firstLesson))
    XCTAssertEqual(wait(firstLesson, plan: ready), .lessonReady(firstLesson))
  }

  func testOffersThePlanToALearnerWhoTailoredItAndToOneWhoFinishedLessonOne() {
    XCTAssertEqual(wait(lesson(.ready), plan: ready, tailor: true), .planReady)
    XCTAssertEqual(wait(lesson(.done), plan: ready), .planReady)
  }

  func testWaitsForThePlanThenItsNoticeOnceLessonOneIsOver() {
    XCTAssertEqual(wait(lesson(.done)), .plan(.building))
    XCTAssertEqual(wait(lesson(.done), plan: reading), .plan(.notice))
  }

  func testOffersThePlanWhenLessonOneCouldntBeWrittenAndSaysABuildStoppedUntilThen() {
    XCTAssertEqual(wait(lesson(.stopped), stop: .generation), .stopped(.generation))
    XCTAssertEqual(wait(lesson(.stopped)), .plan(.building))
    XCTAssertEqual(wait(lesson(.stopped), plan: ready, stop: .generation), .planReady)
  }

  /// Main's finding: with the plan built and lesson 1 still written, three lost reads left the strip
  /// saying "Writing lesson 1" with no Reconnect, on the questions and on the plan's own wait. A stop
  /// shows whenever there is one, once nothing is ready.
  func testAStopShowsWhetherThePlanIsBuiltOrNot() {
    let writing = lesson(.writing)

    XCTAssertEqual(wait(writing, plan: ready, stop: .connection), .stopped(.connection))
    XCTAssertEqual(wait(writing, plan: ready, stop: .generation), .stopped(.generation))
    XCTAssertEqual(wait(lesson(.done), plan: reading, stop: .connection), .stopped(.connection))
    XCTAssertEqual(
      wait(lesson(.ready), plan: ready, stop: .connection), .lessonReady(lesson(.ready)))
    XCTAssertEqual(wait(lesson(.done), plan: ready, stop: .connection), .planReady)
  }
}
