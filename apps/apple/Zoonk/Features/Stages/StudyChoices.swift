import SwiftUI

private let offLabel = String(
  localized: "Off", table: "Plan",
  comment:
    "[setting] A setting's value when it's switched off, the word a settings screen shows beside a switch that's off: no daily review or no mock exams."
)

/// When mock exams come on their own between blocks, as the API names it.
enum MockCadence: String, CaseIterable, Codable, Sendable {
  case usual
  case weekly
  case off

  var label: String {
    switch self {
    case .usual:
      String(
        localized: "Usual", table: "Plan",
        comment: "[setting] The plan's Mock exams setting: as often as usual")
    case .weekly:
      String(
        localized: "Weekly", table: "Plan",
        comment: "[setting] The plan's Mock exams setting: one comes every week")
    case .off:
      offLabel
    }
  }
}

struct PlanReviewRow: View {
  let editor: PlanEditor
  let plan: GoalPlan

  var body: some View {
    let off = plan.steering.review.off

    SettingPicker(
      title: Text(verbatim: LearnKind.review.name),
      systemImage: LearnKind.review.systemImage,
      selection: Binding {
        off
      } set: { picked in
        guard picked != off else { return }
        editor.run { await editor.change([.review(off: picked)]) }
      },
      shown: Text(verbatim: label(off: off))
    ) {
      ForEach([false, true], id: \.self) { Text(verbatim: label(off: $0)).tag($0) }
    }
  }

  private func label(off: Bool) -> String {
    off
      ? offLabel
      : String(
        localized: "On", table: "Plan",
        comment: "[setting] The plan's Review setting: the daily review comes")
  }
}

struct PlanMocksRow: View {
  let editor: PlanEditor
  let cadence: MockCadence

  var body: some View {
    SettingPicker(
      title: Text(
        "Mock exams", tableName: "Plan",
        comment: "The plan's setting for when mock exams come on their own"),
      systemImage: LearnKind.mock.systemImage,
      selection: Binding {
        cadence
      } set: { picked in
        guard picked != cadence else { return }
        editor.run { await editor.change([.mockCadence(picked)]) }
      },
      shown: Text(verbatim: cadence.label)
    ) {
      ForEach(MockCadence.allCases, id: \.self) { Text(verbatim: $0.label).tag($0) }
    }
  }
}
