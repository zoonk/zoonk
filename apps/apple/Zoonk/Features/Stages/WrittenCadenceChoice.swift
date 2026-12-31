import SwiftUI

/// Main's `WrittenCadenceChoice`: when the exam's written parts are practiced, on the plan's
/// settings and on a written part's page.
struct WrittenCadenceChoice: View {
  let practice: GoalPlan.WrittenPractice
  /// The cadence a change still out asked for, shown until it answers.
  var asked: String?
  let pick: (String) -> Void

  var body: some View {
    let shown = asked ?? practice.cadence

    // The parts' names come from the notice, so none is set mid-sentence in a language's own
    // casing.
    SettingPicker(
      title: Text(
        "When to practice writing", tableName: "Plan",
        comment: "Setting: when the exam's written parts are practiced"),
      systemImage: "pencil.line",
      selection: Binding {
        shown
      } set: { cadence in
        if cadence != shown {
          pick(cadence)
        }
      },
      shown: Text(verbatim: WrittenCadence(shown).label(practice))
    ) {
      ForEach(WrittenCadence.allCases, id: \.self) { cadence in
        Text(verbatim: cadence.label(practice)).tag(cadence.rawValue)
      }
    }
  }
}

/// How often the exam's written parts are practiced, as the API names it: the spaced ones by about
/// how many lessons apart they come, from the least writing to the most.
enum WrittenCadence: String, CaseIterable {
  case finalWeeks
  case biweekly
  case weekly

  init(_ cadence: String) {
    self = WrittenCadence(rawValue: cadence) ?? .finalWeeks
  }

  func label(_ practice: GoalPlan.WrittenPractice) -> String {
    switch self {
    case .weekly:
      String(
        localized: "Every \(practice.lessonsBetween.weekly) lessons", table: "Plan",
        comment: "Written practice cadence")
    case .biweekly:
      String(
        localized: "Every \(practice.lessonsBetween.biweekly) lessons", table: "Plan",
        comment: "Written practice cadence")
    case .finalWeeks:
      String(localized: "Close to the exam", table: "Plan", comment: "Written practice cadence")
    }
  }

  /// What the editor says once the cadence is saved.
  var changed: String {
    switch self {
    case .weekly:
      String(
        localized: "Writing practice more often from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case .biweekly:
      String(
        localized: "Writing practice now and then from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case .finalWeeks:
      String(
        localized: "Writing practice only close to the exam from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    }
  }
}
