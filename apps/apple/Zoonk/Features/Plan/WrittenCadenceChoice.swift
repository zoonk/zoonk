import SwiftUI

/// Main's `WrittenCadenceChoice`: when the exam's written parts are practiced, on the plan's
/// settings and on a written part's page. "Only the final weeks" is there once the plan has them.
struct WrittenCadenceChoice: View {
  let practice: GoalPlan.WrittenPractice
  /// The cadence a change still out asked for, shown until it answers.
  var asked: String?
  let pick: (String) -> Void

  var body: some View {
    let shown = asked ?? practice.cadence

    Picker(
      selection: Binding {
        shown
      } set: { cadence in
        if cadence != shown {
          pick(cadence)
        }
      }
    ) {
      Text(
        "Every week (recommended)", tableName: "Plan",
        comment: "Written practice cadence, the one that improves writing the most"
      )
      .tag("weekly")
      Self.label("biweekly").tag("biweekly")

      if practice.finalWeeksFrom != nil {
        Self.label("finalWeeks").tag("finalWeeks")
      }
    } label: {
      // The parts' names come from the notice, so none is set mid-sentence in a language's own
      // casing.
      Label {
        Text(
          "When to practice writing", tableName: "Plan",
          comment: "Setting: when the exam's written parts are practiced")
      } icon: {
        Image(systemName: "pencil.line")
      }
    } currentValueLabel: {
      Self.label(shown)
    }
    .layoutCellControl("picker")
  }

  static func label(_ cadence: String) -> Text {
    switch cadence {
    case "biweekly":
      Text("Every other week", tableName: "Plan", comment: "Written practice cadence")
    case "finalWeeks":
      Text("Only the final weeks", tableName: "Plan", comment: "Written practice cadence")
    default:
      Text("Every week", tableName: "Plan", comment: "Written practice cadence")
    }
  }

  /// What the plan says once a pick saved.
  static func changed(_ cadence: String) -> String {
    switch cadence {
    case "biweekly":
      String(
        localized: "Writing practice every other week from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case "finalWeeks":
      String(
        localized: "Writing practice only in the final weeks from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    default:
      String(
        localized: "Writing practice every week from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    }
  }
}
