import SwiftUI

/// Main's `LessonAllowance`: the free lessons drawn where a learner plans around them, what's left
/// of how many as the figure, when more come back beside it, and a cell for each lesson.
struct LessonAllowance: View {
  let allowance: Allowance
  /// The refusal once they're used up, which says when more come back.
  let limit: HelpLimit?

  var body: some View {
    AllowanceReadout(
      allowance: allowance,
      left: AttributedString(
        localized: "**\(allowance.left)** of \(allowance.total) left", table: "Subscriptions"),
      back: limit?.comesBackReadout())
  }
}

extension Allowance {
  /// Main's `useLeftWords`.
  var leftWords: String {
    String(
      localized: "\(left) left", table: "Home", locale: .appLanguage,
      comment:
        "On a row of lessons, beside their cells: how many the learner has left, as in “2 left”.")
  }
}
