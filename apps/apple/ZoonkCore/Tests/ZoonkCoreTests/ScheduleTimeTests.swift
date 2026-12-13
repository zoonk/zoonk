import XCTest

@testable import ZoonkCore

final class ScheduleTimeTests: XCTestCase {
  private func everything(_ minutes: Int) -> TimeToCover.Suggested {
    .init(kind: .everything, minutes: minutes, split: nil)
  }

  private func found(
    suggested: TimeToCover.Suggested? = .init(kind: .everything, minutes: 35, split: nil),
    pastDate: Bool = false
  ) -> TimeToCover {
    TimeToCover(
      fittingDate: nil, pastDate: pastDate, readingNotice: false, ready: true,
      suggested: suggested, targetDate: "2028-10-29", targetDateNamedMonth: false)
  }

  private func everythingAt(_ minutes: Int) -> TimeToCover {
    found(suggested: everything(minutes))
  }

  private var noSuggestion: TimeToCover { found(suggested: nil) }

  private var passed: TimeToCover { found(suggested: nil, pastDate: true) }

  private func shown(
    first: TimeToCover?,
    found: TimeToCover?,
    picked: Int? = nil,
    startsOnRecommended: Bool = false
  ) -> Int {
    ScheduleTime.shownMinutes(
      fallback: 60, startsOnRecommended: startsOnRecommended, first: first, found: found,
      picked: picked)
  }

  private func waits(
    first: TimeToCover? = TimeToCover(
      fittingDate: nil, pastDate: false, readingNotice: false, ready: true,
      suggested: .init(kind: .everything, minutes: 35, split: nil), targetDate: "2028-10-29",
      targetDateNamedMonth: false),
    found: TimeToCover? = nil, picked: Int? = nil, failed: Bool = false, follows: Bool = true,
    startsOnRecommended: Bool = false
  ) -> Bool {
    ScheduleTime.waitsForSuggestion(
      startsOnRecommended: startsOnRecommended, failed: failed, first: first, follows: follows,
      found: found, picked: picked)
  }

  func testShowsTheScreensOwnTimeUntilThePlansFirstAnswerSoTheresAlwaysATimeToSave() {
    XCTAssertEqual(shown(first: nil, found: nil), 60)
  }

  func testAShorterDayOpensOnTheRecommendedTimeUntilTheLearnerPicksOne() {
    XCTAssertEqual(shown(first: nil, found: nil, startsOnRecommended: true), 60)
    XCTAssertEqual(shown(first: found(), found: found(), startsOnRecommended: true), 60)
    XCTAssertEqual(
      shown(first: found(), found: found(), picked: 35, startsOnRecommended: true), 35)
    XCTAssertEqual(
      ScheduleTime.pickedMinutes(
        startsOnRecommended: true, first: found(), found: found(), minutes: 35), 35)
    XCTAssertFalse(waits(startsOnRecommended: true))
  }

  func testStartsOnTheSuggestionAndFollowsItAsTheDaysChange() {
    XCTAssertEqual(shown(first: found(), found: found()), 35)
    XCTAssertEqual(shown(first: found(), found: everythingAt(30)), 30)
  }

  func testKeepsTheFirstSuggestionWhenOtherDaysHaveNone() {
    XCTAssertEqual(shown(first: found(), found: noSuggestion), 35)
  }

  func testKeepsTheLearnersOwnTimeOverTheSuggestion() {
    XCTAssertEqual(shown(first: found(), found: found(), picked: 90), 90)
  }

  func testKeepsTheScreensOwnTimeWhenItStartedWithoutASuggestion() {
    XCTAssertEqual(shown(first: noSuggestion, found: noSuggestion), 60)
    XCTAssertEqual(shown(first: noSuggestion, found: found()), 60)
  }

  func testFallsBackToTheScreensOwnTimeWhenNoSuggestionComes() {
    XCTAssertEqual(shown(first: passed, found: passed), 60)
  }

  func testPickingTheSuggestionBackFollowsItAgain() {
    XCTAssertNil(
      ScheduleTime.pickedMinutes(
        startsOnRecommended: false, first: found(), found: found(), minutes: 35))
    XCTAssertEqual(
      ScheduleTime.pickedMinutes(
        startsOnRecommended: false, first: found(), found: found(), minutes: 30), 30)
  }

  func testKeepsTheSuggestionAsTheLearnersOwnOnAScreenThatStartedWithoutOne() {
    XCTAssertEqual(
      ScheduleTime.pickedMinutes(
        startsOnRecommended: false, first: noSuggestion, found: found(), minutes: 35), 35)
  }

  func testMarksTheTimeWhileTheSuggestionShownIsStillTheOneForTheDaysBefore() {
    XCTAssertTrue(waits())
  }

  func testMarksTheScreensOwnTimeUntilThePlansFirstAnswerWhereTheSuggestionWillTakeItsPlace() {
    XCTAssertTrue(waits(first: nil))
    XCTAssertFalse(waits(first: nil, follows: false))
  }

  func testGoesOnWithThePlansAnswerForTheDaysShownOrTheLearnersOwnTime() {
    XCTAssertFalse(waits(found: everythingAt(50)))
    XCTAssertFalse(waits(picked: 35))
  }

  func testNeverWaitsForAnAnswerThatIsntComingOrOnATimeThatDoesntFollowOne() {
    XCTAssertFalse(waits(failed: true))
    XCTAssertFalse(waits(first: passed))
  }

  func testAsksAboutAWeekendTimeOfItsOwnOnlyWhereItDiffers() {
    XCTAssertEqual(
      ScheduleTime.studyWeek(days: [1, 6], minutes: 30, weekend: 30),
      ScheduleWeek(studyDays: [1, 6]))
    XCTAssertEqual(
      ScheduleTime.studyWeek(days: [1, 6], minutes: 30, weekend: 60),
      ScheduleWeek(studyDays: [1, 6], weekendMinutes: 60))
    XCTAssertEqual(
      ScheduleTime.findWeek(days: [0, 6], weekend: 30),
      ScheduleWeek(studyDays: [0, 6], weekendMinutes: 30))
  }

  private let ready = PlanReadiness(ready: true, readingNotice: false)
  private let building = PlanReadiness(ready: false, readingNotice: false)
  private let reading = PlanReadiness(ready: false, readingNotice: true)

  private func wait(
    opened: PlanReadiness, last: PlanReadiness? = nil, runEnded: Bool = false
  ) -> ScheduleTime.Wait? {
    ScheduleTime.wait(opened: opened, last: last, runEnded: runEnded)
  }

  /// A run that ended long ago replays at once, while the plan may still owe placement.
  func testARunThatEndedWaitsForThePlansFirstAnswer() {
    XCTAssertEqual(wait(opened: building, runEnded: true), .building)
  }

  func testFollowsThePlansAnswersOnceOneCame() {
    XCTAssertNil(wait(opened: building, last: ready))
    XCTAssertEqual(wait(opened: ready, last: reading), .readingNotice)
    XCTAssertEqual(wait(opened: reading, last: building), .building)
  }

  func testAsksOnceTheRunEndedWhileThePlanStillWorksTheTimeOut() {
    XCTAssertNil(wait(opened: building, last: building, runEnded: true))
    XCTAssertEqual(wait(opened: building, last: reading, runEnded: true), .readingNotice)
  }
}
