import SwiftUI

/// Main's `PlanAudienceChoice`: whom the lessons are written for, as the learner says it about
/// themselves. A new answer rebuilds the plan, so it asks first; the old answer stays picked until
/// the new one saves.
struct PlanAudienceSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var asking: GoalAudience.Audience?
  @State private var saving = false
  @State private var failed = false

  let goal: LearnerGoal

  var body: some View {
    if let audience = goal.audience {
      Section {
        row(.practitioner, shown: audience.shown)
        row(.general, shown: audience.shown)
      } header: {
        SectionTitle(
          Text(
            "Your background", tableName: "Plan",
            comment:
              "Title of a choice between working in the field of the goal's subject or being new to it"
          ))
      }
      .disabled(saving)
      .alert(
        Text(
          "Change your background?", tableName: "Plan",
          comment: "Title of the question before a goal's lessons are written for another reader"),
        isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }),
        presenting: asking
      ) { picked in
        Button(role: .cancel) {
        } label: {
          Text("Cancel", tableName: "Plan", comment: "Cancels a change")
        }

        Button {
          save(picked)
        } label: {
          Text(
            "Change background", tableName: "Plan",
            comment: "Confirms a new background for the goal")
        }
      } message: { picked in
        Text(Self.rebuildLine(picked))
      }
      .alert(
        Text("Couldn't save", tableName: "Plan", comment: "Title of an error saving the goal"),
        isPresented: $failed
      ) {
      } message: {
        Text(
          "Check your connection and try again.", tableName: "Plan",
          comment: "Explains a failed save")
      }
    }
  }

  private func row(_ value: GoalAudience.Audience, shown: GoalAudience.Audience) -> some View {
    ChoiceRow(Text(Self.label(value)), detail: Text(Self.detail(value)), isPicked: shown == value) {
      if value != shown {
        asking = value
      }
    }
  }

  private func save(_ picked: GoalAudience.Audience) {
    saving = true

    Task {
      failed = !(await learner.setAudience(picked, goalID: goal.id))
      saving = false
    }
  }

  static func label(_ value: GoalAudience.Audience) -> String {
    switch value {
    case .general:
      String(
        localized: "I'm new to this field", table: "Plan",
        comment:
          "A choice about the learner's background: they don't work in the field of the subject they're learning."
      )
    case .practitioner:
      String(
        localized: "I work in this field", table: "Plan",
        comment:
          "A choice about the learner's background: they work in the field of the subject they're learning, such as a doctor learning about a disease."
      )
    }
  }

  private static func detail(_ value: GoalAudience.Audience) -> String {
    switch value {
    case .general:
      String(
        localized: "Lessons explain the field's terms as they come up", table: "Plan",
        comment: "Under the choice of being new to the goal's field")
    case .practitioner:
      String(
        localized: "Lessons use the field's terms and cases", table: "Plan",
        comment: "Under the choice of working in the goal's field")
    }
  }

  private static func rebuildLine(_ value: GoalAudience.Audience) -> String {
    switch value {
    case .general:
      String(
        localized:
          "We'll write your next lessons for someone new to this field. Finished lessons stay done.",
        table: "Plan", comment: "Under the question before switching to lessons for a newcomer")
    case .practitioner:
      String(
        localized:
          "We'll write your next lessons for someone who works in this field. Finished lessons stay done.",
        table: "Plan",
        comment: "Under the question before switching to lessons for someone in the field")
    }
  }
}
