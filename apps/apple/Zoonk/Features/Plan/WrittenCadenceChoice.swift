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
      Text(verbatim: WrittenCadence.recommended(practice)).tag("weekly")
      Text(verbatim: WrittenCadence.biweekly.label(practice)).tag("biweekly")

      if practice.finalWeeksFrom != nil {
        Text(verbatim: WrittenCadence.finalWeeks.label(practice)).tag("finalWeeks")
      }
    }
  }

  /// What the plan says once a pick saved.
  static func changed(_ cadence: String) -> String {
    WrittenCadence(cadence).changed
  }
}

/// How often the exam's written parts are practiced, as the API names it: the spaced ones by about
/// how many lessons apart they come.
enum WrittenCadence: String, CaseIterable {
  case weekly
  case biweekly
  case finalWeeks

  init(_ cadence: String) {
    self = WrittenCadence(rawValue: cadence) ?? .weekly
  }

  static func recommended(_ practice: GoalPlan.WrittenPractice) -> String {
    String(
      localized: "About every \(practice.lessonsBetween.weekly) lessons (recommended)",
      table: "Plan",
      comment: "Written practice cadence, the one that improves writing the most")
  }

  func label(_ practice: GoalPlan.WrittenPractice) -> String {
    switch self {
    case .weekly:
      String(
        localized: "About every \(practice.lessonsBetween.weekly) lessons", table: "Plan",
        comment: "Written practice cadence")
    case .biweekly:
      String(
        localized: "About every \(practice.lessonsBetween.biweekly) lessons", table: "Plan",
        comment: "Written practice cadence")
    case .finalWeeks:
      String(localized: "Only the final weeks", table: "Plan", comment: "Written practice cadence")
    }
  }

  /// What the editor says once the cadence is saved.
  var changed: String {
    switch self {
    case .weekly:
      String(
        localized: "Writing practice as often as recommended from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case .biweekly:
      String(
        localized: "Writing practice half as often as recommended from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case .finalWeeks:
      String(
        localized: "Writing practice only in the final weeks from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    }
  }
}
