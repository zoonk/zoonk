import XCTest

@testable import Zoonk

final class AdjustPlanTests: XCTestCase {
  func testSetupNeedsAnExplicitDeviceAndOtherAnswersDropIt() {
    XCTAssertNil(ToolAnswer(choice: nil, system: nil))
    XCTAssertNil(ToolAnswer(choice: .setup, system: nil))
    XCTAssertEqual(ToolAnswer(choice: .setup, system: "windows")?.system, "windows")
    XCTAssertNil(ToolAnswer(choice: .have, system: "windows")?.system)
  }

  func testStudiedCoreAddsOnlyItsExtraLessonsAndCanReturnToItsSavedDepth() {
    let studied = GoalPlan.Bases.Item(
      area: "Math", choice: .essential, choices: [.deep],
      lessons: .init(deep: 6, essential: 2, quick: 1), name: "Fractions", skillId: "a",
      studied: true)
    let open = GoalPlan.Bases.Item(
      area: "Math", choice: .essential, choices: [.deep, .essential, .quick, .skip],
      lessons: .init(deep: 12, essential: 4, quick: 1), name: "Ratios", skillId: "b", studied: false
    )
    let bases = GoalPlan.Bases(items: [studied, open])
    XCTAssertEqual(bases.remainingLessons(), 4)
    XCTAssertEqual(bases.remainingLessons(for: .deep), 16)
    XCTAssertEqual(bases.remainingLessons(for: .quick), 1)
    XCTAssertEqual(bases.remainingLessons(for: .skip), 0)
    XCTAssertEqual(studied.applying(.quick), .essential)
    XCTAssertEqual(GoalPlan.Bases(items: [studied]).options, [.deep])
  }
}
