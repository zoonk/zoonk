import SwiftUI

struct PlanAudienceSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var asking: GoalAudience.Audience?
  @State private var saving = false
  @State private var failed = false
  @State private var retrying = false

  let goal: LearnerGoal

  var body: some View {
    if let audience = goal.audience {
      Section {
        row(.practitioner, audience: audience)
        row(.general, audience: audience)

        if audience.switching != nil, audience.rebuild == .failed {
          BusyButton(isBusy: retrying, action: retry) {
            Text("Try again", tableName: "Plan", comment: "Starts preparing the new plan again")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
          .listRowSeparator(.hidden)
        }
      } header: {
        SectionTitle(Text(AudienceWords.sectionTitle))
      }
      .disabled(saving)
      .alert(
        Text(asking.map(AudienceWords.question) ?? ""),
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
          Text("Change my plan", tableName: "Plan")
        }
      } message: { picked in
        Text(
          PlanChangeEffect.audienceText(
            PlanEffect.AudienceMove(
              after: picked.rawValue, before: picked == .practitioner ? "general" : "practitioner"
            )))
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

  /// Under the pick, what it promises; while its lessons are written, or after writing them
  /// stopped, how that's going instead, since the promise isn't true yet.
  private func detail(_ value: GoalAudience.Audience, audience: GoalAudience) -> String {
    guard value == audience.shown, audience.switching != nil else {
      return Self.detail(value)
    }

    switch audience.rebuild {
    case .preparing:
      return String(localized: "Getting your new plan ready", table: "Plan")
    case .failed:
      return String(localized: "Your new plan couldn't be made", table: "Plan")
    default:
      return Self.detail(value)
    }
  }

  private func retry() {
    retrying = true

    Task {
      failed = !(await learner.retryRebuild(goalID: goal.id))
      retrying = false
    }
  }

  private func row(_ value: GoalAudience.Audience, audience: GoalAudience) -> some View {
    ChoiceRow(
      Text(Self.label(value)), detail: Text(detail(value, audience: audience)),
      isPicked: audience.shown == value
    ) {
      if value != audience.shown {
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
}

/// Lessons written for professionals, as a row on the Plan that opens the choice: a wrong call
/// costs the whole plan, so it's in sight where the plan is. Lessons for everyone say nothing.
struct PlanAudienceRow: View {
  let context: PlanContext

  var body: some View {
    if context.goal.audience?.built == .practitioner {
      Button {
        context.adjust(.audience)
      } label: {
        ListRow(Text(AudienceWords.name(.practitioner))) {
          Image(systemName: AudienceWords.symbol(.practitioner))
        } trailing: {
          EmptyView()
        }
        .disclosureChevron()
        .paddedAsDividedRow()
      }
      .tint(.primary)
      .padsItselfAsDividedRow()
    }
  }
}

/// Lessons written for professionals, said where the plan is first shown, with the way to change it.
struct PlanAudienceLine: View {
  let goal: LearnerGoal
  let change: () -> Void

  var body: some View {
    if goal.audience?.built == .practitioner {
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        Image(systemName: AudienceWords.symbol(.practitioner))
          .accessibilityHidden(true)

        SentenceWithAction(
          AttributedString(AudienceWords.name(.practitioner)),
          action: String(
            localized: "Change", table: "Plan",
            comment: "Opens the plan's settings to change what the line before it says"),
          separator: "\u{00A0}· ", perform: change
        )
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .listRowSeparator(.hidden)
    }
  }
}
