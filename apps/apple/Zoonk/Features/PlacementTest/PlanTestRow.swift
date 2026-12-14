import SwiftUI

/// Main's `PlanFocusTest` and `PlanPlacementTest`: the plan's way into the test of what the learner
/// already knows (an exam's Focus test, a course's test or a language's level test), one line with
/// the next question of one under way or "Result" at its end.
struct PlanTestRow: View {
  enum Test: Equatable {
    case focus(FocusTestSummary)
    case placement(PlanPlacementTest)
  }

  let goalId: String
  let test: Test
  /// A language goal's language, which names its level test.
  let language: String?

  /// The plan's test row, when it has one to show.
  init?(goalId: String, plan: GoalPlan) {
    if let focusTest = plan.focusTest {
      test = .focus(focusTest)
    } else if let placementTest = plan.placementTest, placementTest.isShown {
      test = .placement(placementTest)
    } else {
      return nil
    }

    self.goalId = goalId
    language = plan.languageAim?.targetLanguage
  }

  private var route: AppRoute {
    switch test {
    case .focus: .focusTest(goalId: goalId)
    case .placement(let test):
      test.kind == .language ? .levelTest(goalId: goalId) : .placementTest(goalId: goalId)
    }
  }

  var body: some View {
    PlanRouteLink(route: route) {
      ListRow(Text(name), description: invitation) {
        Image(systemName: symbol)
      } trailing: {
        detail.map { Text($0).typeStyle(.meta).foregroundStyle(.mutedForeground) }
      }
    }
  }

  private var invitation: Text? {
    guard end == nil else { return nil }
    switch test {
    case .focus(let summary):
      return Text(FocusTestCopy.title(findsFocus: summary.suggestsFocus))
    case .placement: return nil
    }
  }

  private var detail: String? {
    if case .placement(let test) = self.test, test.kind == .learn, end == nil {
      return String(
        localized: "Test", table: "Onboarding",
        comment:
          "[placement-test] The name of a course's placement test, on the card that offers it.")
    }
    return end
  }

  private var name: LocalizedStringResource {
    switch test {
    case .focus: FocusTestCopy.name
    case .placement(let test):
      test.kind == .language
        ? PlacementTestCopy.levelTestName(language)
        : (end == nil ? TestCopy.skipWhatYouKnow : PlacementTestCopy.learnName)
    }
  }

  private var symbol: String {
    switch test {
    case .focus: "scope"
    case .placement: "forward"
    }
  }

  private var end: String? {
    switch test {
    case .focus(let summary): FocusTestCopy.rowEnd(summary)
    case .placement(let test): PlacementTestCopy.rowEnd(test)
    }
  }
}
