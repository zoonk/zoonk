import SwiftUI

/// Main's `PlanExam`: an exam's own settings as one list. A choice of several keeps its options in
/// sight in its own section after it.
struct PlanExamSettings: View {
  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan
  let store: PlanStore
  let pickExamDate: () -> Void

  var body: some View {
    Section {
      if let examDate = plan.examDate {
        ExamDateRow(examDate: examDate, open: pickExamDate)
      }

      PlanFocusRow(goal: goal, plan: plan, store: store)

      ForEach(plan.examChoices.filter { $0.take <= 1 }) { choice in
        choiceRow(choice)
          .id(AdjustPlanSheet.Section.choice(choice.group))
      }

      if let written = plan.writtenPractice {
        writtenRow(written)
      }

      SettingToggle(
        isOn: Binding(
          get: { plan.keepsStudying },
          set: { on in editor.run { await editor.change([.fullCourse(on)]) } }),
        title: Text(
          "Keep studying after the exam", tableName: "Plan",
          comment: "Setting: the plan goes on after the exam"),
        systemImage: "figure.walk")
    }
  }

  /// Main's `OneOptionChoice`: a choice of one, as a row.
  private func choiceRow(_ choice: GoalPlan.ExamChoice) -> some View {
    let saved = choice.subjects.first ?? ""
    let picked = choice.options.first { $0.name == saved }

    return SettingPicker(
      title: Text(verbatim: choice.group), systemImage: "signpost.right",
      selection: Binding(
        get: { saved },
        set: { subject in
          guard !subject.isEmpty, subject != saved else {
            return
          }

          editor.run { await editor.chooseExamOptions([subject], in: choice.group) }
        }),
      shown: picked.map { Text(verbatim: $0.shortName ?? $0.name) } ?? notSet
    ) {
      if saved.isEmpty {
        notSet.tag("")
      }

      ForEach(choice.options, id: \.self) { option in
        Text(verbatim: option.shortName ?? option.name).tag(option.name)
      }
    }
  }

  /// Main's `WrittenCadenceChoice`. The parts' names come from the notice, so none is set
  /// mid-sentence in a language's own casing.
  private func writtenRow(_ written: GoalPlan.WrittenPractice) -> some View {
    let cadences = WrittenCadence.allCases.filter {
      $0 != .finalWeeks || written.finalWeeksFrom != nil
    }

    return SettingPicker(
      title: Text(
        "When to practice writing", tableName: "Plan",
        comment: "Setting: how often the exam's written parts are practiced"),
      systemImage: "pencil.line",
      selection: Binding(
        get: { written.cadence },
        set: { cadence in
          guard cadence != written.cadence, let picked = WrittenCadence(rawValue: cadence) else {
            return
          }

          editor.run { await editor.change([.writtenCadence(cadence)], sentence: picked.changed) }
        }),
      shown: Text(WrittenCadence(rawValue: written.cadence)?.label ?? WrittenCadence.weekly.label)
    ) {
      ForEach(cadences, id: \.self) { cadence in
        Text(cadence == .weekly ? WrittenCadence.recommended : cadence.label)
          .tag(cadence.rawValue)
      }
    }
  }

  private var notSet: Text {
    Text("Not set", tableName: "Plan", comment: "An exam choice not made yet")
  }
}

/// How often the exam's written parts are practiced, as the API names it.
private enum WrittenCadence: String, CaseIterable {
  case weekly
  case biweekly
  case finalWeeks

  static let recommended = String(
    localized: "Every week (recommended)", table: "Plan",
    comment: "Written practice cadence, the one that improves writing the most")

  var label: String {
    switch self {
    case .weekly:
      String(localized: "Every week", table: "Plan", comment: "Written practice cadence")
    case .biweekly:
      String(localized: "Every other week", table: "Plan", comment: "Written practice cadence")
    case .finalWeeks:
      String(localized: "Only the final weeks", table: "Plan", comment: "Written practice cadence")
    }
  }

  /// What the editor says once the cadence is saved.
  var changed: String {
    switch self {
    case .weekly:
      String(
        localized: "Writing practice every week from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case .biweekly:
      String(
        localized: "Writing practice every other week from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    case .finalWeeks:
      String(
        localized: "Writing practice only in the final weeks from now on.", table: "Plan",
        comment: "Says the written practice cadence changed")
    }
  }
}
