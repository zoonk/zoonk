import XCTest

@testable import Zoonk

final class GoalStartLimitTests: XCTestCase {
  func testResumeKeepsTheUnfinishedGoalForStartToOpen() throws {
    let response = Data(
      #"{"resume":{"kind":"goal","goalId":"unfinished-goal","title":"Stocks"}}"#.utf8)
    let resume = try JSONDecoder().decode(OnboardingResume.self, from: response)

    XCTAssertEqual(resume.goalID, "unfinished-goal")
    XCTAssertNil(resume.draft)
  }

  func testAFreeLearnerAtTheActiveGoalCapIsToldToPauseOrGetPlus() {
    XCTAssertEqual(allowance(activeGoals: 3).goalStartLimit, .activeGoals)
  }

  func testEditingAConfirmedGoalFreesOnlyItsActivePlace() throws {
    var plan = allowance(activeGoals: 3)
    XCTAssertNil(plan.replacementLimit)
    plan.newGoalsToday = .init(limit: 2, used: 2)
    XCTAssertEqual(GoalLimitReason(try XCTUnwrap(plan.replacementLimit)), .dailyGoals)
    plan.newGoalsToday.used = 1
    let opens = Date(timeIntervalSince1970: 1_795_339_800)
    plan.newGoalsMonthly = .init(limit: 8, used: 8, availableAt: opens)
    XCTAssertEqual(GoalLimitReason(try XCTUnwrap(plan.replacementLimit)).availableAt, opens)

    let guest = PlanAllowance(
      tier: .guest, buddyMessagesToday: 0, buddyMessagesDailyLimit: nil,
      activeGoals: .init(limit: 1, used: 1), newGoalsTotal: .init(limit: 1, used: 1))
    XCTAssertEqual(GoalLimitReason(try XCTUnwrap(guest.replacementLimit)), .guest)
  }

  /// The monthly goals gate stands in for the start until its day has come, then the start is back
  /// and the gate goes; the goals studied at once never pass on their own.
  func testTheMonthlyGoalsGateGivesTheStartBackOnItsDay() {
    let opens = Date(timeIntervalSince1970: 1_795_339_800)
    let monthly = GoalLimitReason.monthlyGoals(.usedUp(tier: .free, availableAt: opens))

    XCTAssertTrue(monthly.holdsStart(at: opens.addingTimeInterval(-60)))
    XCTAssertFalse(monthly.holdsStart(at: opens))
    XCTAssertTrue(GoalLimitReason.activeGoals.holdsStart(at: opens))
  }

  private func allowance(activeGoals used: Int) -> PlanAllowance {
    PlanAllowance(
      tier: .free, buddyMessagesToday: 0, buddyMessagesDailyLimit: nil,
      activeGoals: PlanAllowance.Cap(limit: 3, used: used))
  }
}
