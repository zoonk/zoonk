import SwiftUI

/// Holds only what adjusts the plan: how lessons feel is said to the buddy, who proposes the change.
struct AdjustPlanSections<Language: View>: View {
  let editor: PlanEditor
  let goal: LearnerGoal
  let plan: GoalPlan
  let audience: PlanAudienceVisit?
  let changeBases: () -> Void
  /// Closes the editor, then opens sign-up.
  let createAccount: () -> Void
  /// The goal's own settings, after the prerequisites as main's editor has them.
  @ViewBuilder let language: Language

  var body: some View {
    // Main's `ExamChoiceSections`: a choice of several keeps its options in sight.
    ForEach(plan.examChoices.filter { $0.take > 1 }) { choice in
      PlanExamChoiceSection(editor: editor, choice: choice)
    }

    let bases = plan.bases.flatMap { $0.items.isEmpty ? nil : $0 }
    // An exam lists its review with its own settings, beside its mock exams.
    let hasReview = goal.kind != .exam

    if bases != nil || hasReview {
      Section {
        if let bases {
          Button(action: changeBases) {
            SettingRowLabel(
              title: Text(
                "Prerequisites", tableName: "Plan", comment: "Section of the plan's prerequisites"),
              systemImage: "square.3.layers.3d",
              value: Text(verbatim: planLessonCount(bases.remainingLessons()))
            )
            .disclosureChevron()
          }
        }

        if hasReview {
          PlanReviewRow(editor: editor, plan: plan)
        }
      }
    }

    if let audience {
      PlanAudienceSection(goal: goal, visit: audience, createAccount: createAccount)
    }

    language

    if goal.kind == .language {
      PlanActivitiesSection(editor: editor, plan: plan)
    }
  }
}

/// A choice of several, with its options in sight and its own Save.
private struct PlanExamChoiceSection: View {
  let editor: PlanEditor
  let choice: GoalPlan.ExamChoice

  @State private var draft: [String]?

  var body: some View {
    let picked = draft ?? choice.subjects
    let picks = ExamOptionPicks(options: choice.options, take: choice.take, names: picked)

    return Section {
      // Main's quiet line over the options, not a second header line.
      if !takesAnyOption(take: choice.take, options: choice.options.count) {
        ExamPickLimit(take: choice.take)
          .listRowSeparator(.hidden)
          .layoutSectionText()
      }

      ExamOptionChecks(
        options: choice.options, take: choice.take,
        picked: Binding(get: { picked }, set: { draft = $0 }))

      Button {
        editor.run {
          if await editor.chooseExamOptions(picks.names, in: choice.group) {
            draft = nil
          }
        }
      } label: {
        Text("Save", tableName: "Plan", comment: "Saves the options picked for an exam's choice")
      }
      // main-action-in-page -- One question among the plan editor's, saved by itself.
      .buttonStyle(.mainAction)
      .controlSize(.large)
      .disabled(!picks.canSave(over: choice.subjects))
    } header: {
      SectionTitle(Text(verbatim: choice.group))
    }
    .onChange(of: choice.subjects) { draft = nil }
  }
}

private struct PlanActivitiesSection: View {
  let editor: PlanEditor
  let plan: GoalPlan

  var body: some View {
    let skipped = Set(plan.steering.skippedActivities)

    Section {
      FlowLayout(spacing: 8) {
        ForEach(planActivities, id: \.self) { activity in
          let isOn = !skipped.contains(activity)

          ToggleChip(Text(planActivityName(activity)), isOn: isOn) {
            editor.run {
              await editor.change([
                isOn ? .skipActivities([activity]) : .restoreActivities([activity])
              ])
            }
          }
        }
      }
      .layoutCellControl("chips")
    } header: {
      SectionTitle(
        Text(
          "What you practice", tableName: "Plan", comment: "Section of a language plan's activities"
        ))
    }
  }
}
