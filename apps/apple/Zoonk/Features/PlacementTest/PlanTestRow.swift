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

  @Environment(AppRouter.self) private var router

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

  private func open() {
    switch test {
    case .focus: router.open(.focusTest(goalId: goalId))
    case .placement(let test):
      router.open(
        test.kind == .language ? .levelTest(goalId: goalId) : .placementTest(goalId: goalId))
    }
  }

  var menuItem: some View {
    Button(action: open) {
      Label {
        Text(name)
      } icon: {
        Image(systemName: symbol)
      }
      if let end { Text(end) }
    }
  }

  var body: some View {
    Button(action: open) {
      ListRow(Text(name)) {
        Image(systemName: symbol)
      } trailing: {
        end.map { Text($0).typeStyle(.meta).foregroundStyle(.mutedForeground) }
      }
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .padsItselfAsDividedRow()
  }

  private var name: LocalizedStringResource {
    switch test {
    case .focus: FocusTestCopy.name
    case .placement(let test):
      test.kind == .language
        ? PlacementTestCopy.levelTestName(language) : PlacementTestCopy.learnName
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
