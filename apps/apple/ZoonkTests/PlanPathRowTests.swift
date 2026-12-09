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

  func testChapterWithoutADestinationUsesNormalInkUnlessItsLessonsAreBeingWritten() throws {
    let context = try context()
    let ready = PlanChapterRow(context: context, chapter: chapter(writing: false))
    let writing = PlanChapterRow(context: context, chapter: chapter(writing: true))

    XCTAssertEqual(ready.titleColor, Color(.foreground))
    XCTAssertEqual(writing.titleColor, .mutedForeground)
  }

  private func context() throws -> PlanContext {
    PlanContext(
      goal: LearnerGoal(
        dailyMinutes: 20, id: "goal", kind: .exam, language: "en", status: .active,
        targetDate: nil, displayName: "ENEM", title: "ENEM"),
      plan: try goalPlanFixture(), adjust: { _ in }, show: { _ in })
  }

  private func chapter(writing: Bool) -> PlanChapter {
    PlanChapter(
      chapterId: nil, deeper: false, far: false, lessonsDone: 0, lessonsTotal: 1,
      nextDate: nil, skillId: "reading", skills: [], state: .upcoming, testedOut: false,
      title: "Reading", writing: writing)
  }
}
