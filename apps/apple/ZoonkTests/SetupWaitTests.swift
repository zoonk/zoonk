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
    stop: GenerationFailure? = nil, planRevealed: Bool = false, limit: HelpLimit? = nil
  ) -> SetupWait {
    SetupWait(
      firstLesson: firstLesson, plan: plan ?? building, stop: stop, planRevealed: planRevealed,
      limit: limit)
  }

  func testWaitsForLessonOneFirstSayingWhatItsBuildIsOn() {
    XCTAssertEqual(wait(), .lesson(.preparing))
    XCTAssertEqual(
      wait(plan: SetupWait.PlanReadiness(readingNotice: true, ready: false)), .lesson(.notice))
    XCTAssertEqual(wait(lesson(.writing)), .lesson(.writing))
  }

  func testNeverWaitsForALessonOneThatALimitHoldsWhateverItsBuildIsOn() {
    let limit = HelpLimit.limitReached(period: .total, tier: .guest)
    let firstLesson = lesson(.writing)

    XCTAssertEqual(wait(limit: limit), .held(limit, nil))
    XCTAssertEqual(
      wait(firstLesson, stop: .generation, limit: limit), .held(limit, firstLesson))
    XCTAssertEqual(
      wait(lesson(.stopped), plan: ready, limit: limit), .held(limit, lesson(.stopped)))
    XCTAssertEqual(wait(plan: ready, planRevealed: true, limit: limit), .planReady)
  }

  func testOffersAReadyLessonOneEvenWhenTheBuildStoppedOrFinished() {
    let firstLesson = lesson(.ready)

    XCTAssertEqual(wait(firstLesson, stop: .generation), .lessonReady(firstLesson))
    XCTAssertEqual(wait(firstLesson, plan: ready, planRevealed: false), .lessonReady(firstLesson))
  }

  func testOffersThePlanToALearnerWhoTailoredItAndToOneWhoFinishedLessonOne() {
    XCTAssertEqual(wait(lesson(.ready), plan: ready, planRevealed: true), .planReady)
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

  func testAStopShowsWhetherThePlanIsBuiltOrNot() {
    let writing = lesson(.writing)

    XCTAssertEqual(wait(writing, plan: ready, stop: .connection), .stopped(.connection))
    XCTAssertEqual(wait(writing, plan: ready, stop: .generation), .stopped(.generation))
    XCTAssertEqual(wait(lesson(.done), plan: reading, stop: .connection), .stopped(.connection))
    XCTAssertEqual(
      wait(lesson(.ready), plan: ready, stop: .connection), .lessonReady(lesson(.ready)))
    XCTAssertEqual(wait(lesson(.done), plan: ready, stop: .connection), .planReady)
  }

  /// Main's plan wait says each ready thing that arrives while it's open: a screen reader user who
  /// heard lesson 1 was ready still learns the plan is, and nothing is said for what was already there.
  func testThePlansWaitSaysWhatTurnsReadyWhileItsOpen() {
    let firstLesson = lesson(.ready)
    let writing = wait(lesson(.writing))

    XCTAssertEqual(wait(firstLesson).readyNews(opened: writing), .lessonOne)
    XCTAssertEqual(SetupWait.planReady.readyNews(opened: writing), .plan)
    XCTAssertEqual(SetupWait.planReady.readyNews(opened: .lessonReady(firstLesson)), .plan)
    XCTAssertNil(wait(firstLesson).readyNews(opened: .lessonReady(firstLesson)))
    XCTAssertNil(SetupWait.planReady.readyNews(opened: .planReady))
    XCTAssertNil(writing.readyNews(opened: .lesson(.preparing)))
    XCTAssertNil(SetupWait.stopped(.connection).readyNews(opened: writing))
  }
}
