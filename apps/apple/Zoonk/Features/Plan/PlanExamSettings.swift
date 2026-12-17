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
      }

      PlanPracticeRow(editor: editor, plan: plan)
      PlanReviewRow(editor: editor, plan: plan)

      if let mocks = plan.steering.mocks {
        PlanMocksRow(editor: editor, cadence: mocks.cadence)
      }

      if let written = plan.writtenPractice {
        WrittenCadenceChoice(practice: written) { cadence in
          editor.run {
            await editor.change([.writtenCadence(cadence)])
          }
        }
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

  private var notSet: Text {
    Text("Not set", tableName: "Plan", comment: "An exam choice not made yet")
  }
}
