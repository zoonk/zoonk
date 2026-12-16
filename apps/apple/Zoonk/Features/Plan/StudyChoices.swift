import SwiftUI

/// How much practice closes the learner's sets, as the API names it.
enum PracticeAmount: String, CaseIterable, Codable, Sendable {
  case off
  case less
  case usual
  case more

  var label: String {
    switch self {
    case .off:
      String(
        localized: "Off", table: "Plan",
        comment: "[setting] The plan's Practice or Mock exams setting: none comes on its own")
    case .less:
      String(
        localized: "Less", table: "Plan",
        comment: "[setting] The plan's Practice setting: less practice after lessons than usual")
    case .usual:
      String(
        localized: "Usual", table: "Plan",
        comment: "[setting] The plan's Practice or Mock exams setting: as much as usual")
    case .more:
      String(
        localized: "practiceAmountMore", defaultValue: "More", table: "Plan",
        comment: "[setting] The plan's Practice setting: more practice after lessons than usual")
    }
  }
}

/// When mock exams come on their own between sets, as the API names it.
enum MockCadence: String, CaseIterable, Codable, Sendable {
  case usual
  case weekly
  case off

  var label: String {
    switch self {
    case .usual:
      String(
        localized: "Usual", table: "Plan",
        comment: "[setting] The plan's Practice or Mock exams setting: as much as usual")
    case .weekly:
      String(
        localized: "Weekly", table: "Plan",
        comment: "[setting] The plan's Mock exams setting: one comes every week")
    case .off:
      String(
        localized: "Off", table: "Plan",
        comment: "[setting] The plan's Practice or Mock exams setting: none comes on its own")
    }
  }
}

struct PlanPracticeRow: View {
  let editor: PlanEditor
  let plan: GoalPlan

  var body: some View {
    let amount = plan.steering.practice.amount

    SettingPicker(
      title: Text(
        LocalizedStringResource(
          "practiceSetting", defaultValue: "Practice", table: "Plan",
          comment: "[noun] The plan's setting for how much practice comes after lessons")),
      systemImage: LearnKind.practice.systemImage,
      selection: Binding {
        amount
      } set: { picked in
        guard picked != amount else { return }
        editor.run { await editor.change([.practice(picked)]) }
      },
      shown: Text(verbatim: amount.label)
    ) {
      ForEach(PracticeAmount.allCases, id: \.self) { Text(verbatim: $0.label).tag($0) }
    }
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
