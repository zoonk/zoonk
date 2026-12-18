import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class PlanPathRowTests: XCTestCase {
  func testExamFlagOpensTheExamFromThePathSheet() async throws {
    let context = try context()
    var opened: AppRoute?
    try await readsWhatVoiceOverReads()
    let window = try show(
      ZoonkList {
        PlanPathRows(context: context)
      }
      .environment(AppRouter())
      .environment(
        \.planSheetOpen,
        PlanSheetOpen {
          opened = $0
        } subscribe: {
        }
      )
      .zoonkStyles())

    try await activate(where: { $0.hasPrefix(context.goal.displayName) }, in: window)

    XCTAssertEqual(opened, .exam())
  }

  private func context() throws -> PlanContext {
    PlanContext(
      goal: LearnerGoal(
        id: "goal", kind: .exam, language: "en", status: .active,
        targetDate: nil, displayName: "ENEM", title: "ENEM"),
      plan: try goalPlanFixture(), adjust: { _ in }, show: { _ in })
  }
}
