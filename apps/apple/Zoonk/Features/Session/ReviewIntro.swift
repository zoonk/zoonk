import SwiftUI

/// Main's `ReviewIntro`: what a review is and how it picks its questions, one closed row a learner
/// can open.
struct ReviewIntro: View {
  @Binding var isOpen: Bool

  var body: some View {
    DisclosureGroup(isExpanded: $isOpen) {
      row(
        "hourglass",
        Text(
          "Just before you forget", tableName: "Session",
          comment: "How reviews work: when an idea comes back"),
        Text(
          "Each idea you study comes back right before you’d start to forget it.",
          tableName: "Session", comment: "How reviews work: when an idea comes back"))

      row(
        "calendar.badge.clock",
        Text(
          "Right answers wait longer", tableName: "Session",
          comment: "How reviews work: how answers move an idea's next review"),
        Text(
          "Get it right and it returns in days, then weeks, then months. Miss it and it’s back sooner.",
          tableName: "Session",
          comment: "How reviews work: how answers move an idea's next review"))

      row(
        "timer",
        Text("Always short", tableName: "Session", comment: "How reviews work: how long one is"),
        Text(
          "Ten questions at most, even after days away.", tableName: "Session",
          comment: "How reviews work: how long one is"))
    } label: {
      ListRow(
        Text(
          "How reviews work", tableName: "Session",
          comment: "Opens what a review is, on the session's next step when it's a review")
      ) {
        Image(systemName: "arrow.counterclockwise")
          .accessibilityHidden(true)
      }
    }
  }

  private func row(_ symbol: String, _ title: Text, _ description: Text) -> some View {
    ListRow(title, description: description) {
      Image(systemName: symbol)
        .accessibilityHidden(true)
    }
    .accessibilityElement(children: .combine)
  }
}
