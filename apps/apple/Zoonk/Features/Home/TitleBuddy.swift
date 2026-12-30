import SwiftUI

/// Main's `TitleBuddy`: the learner's buddy over a page's title, asleep on a day off or a paused
/// goal, with another face where the page says what happened.
struct TitleBuddy: View {
  @Environment(LearnerSummaryStore.self) private var learner

  var expression: BuddyExpression?

  @ScaledMetric(relativeTo: .largeTitle) private var height = 120.0

  var body: some View {
    BuddyFigure(
      look: learner.summary.value?.buddy ?? BuddyLook(), height: min(height, 160),
      expression: expression
    )
    .padding(.bottom, 4)
    .accessibilityHidden(true)
  }
}
