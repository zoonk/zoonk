import SwiftUI
import XCTest

@testable import Zoonk

final class PresentingTests: XCTestCase {
  /// SwiftUI draws what opens over a page before its environment arrives on a Mac, where reading a
  /// store ends the app.
  @MainActor
  func testALessonAndTheAccountSheetOpenOverThePage() async throws {
    let dependencies = AppDependencies.hosted(learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    let router = AppRouter()
    let window = try showTabs(dependencies, router: router)
    let root = try XCTUnwrap(window.rootViewController)

    router.open(.lesson(lessonId: "l1"))
    try await waitForTestCondition("The lesson did not open") {
      root.presentedViewController?.isBeingPresented == false
    }

    router.present(.account())
    try await waitForTestCondition("The account sheet did not open over the lesson") {
      root.presentedViewController?.presentedViewController?.isBeingPresented == false
    }
  }
}
