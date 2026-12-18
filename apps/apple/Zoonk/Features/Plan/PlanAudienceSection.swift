import SwiftUI

struct PlanAudienceSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var asking: GoalAudience.Audience?

  let goal: LearnerGoal
  let visit: PlanAudienceVisit
  /// Closes the sheet this sits in, then opens sign-up.
  let createAccount: () -> Void

  var body: some View {
    if let audience = goal.audience {
      Section {
        row(.practitioner, audience: audience)
        row(.general, audience: audience)
      } header: {
        SectionTitle(Text(AudienceWords.sectionTitle))
      }
      .disabled(visit.save.isRunning)
      .alert(
        Text(asking.map(AudienceWords.question) ?? ""),
        isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }),
        presenting: asking
      ) { picked in
        Button(role: .cancel) {
        } label: {
          Text("Cancel", tableName: "Plan", comment: "Cancels a change")
        }

        // The alert's preferred action, its one strongest button, as on Today's sheet and the web.
        Button(role: .confirm) {
          visit.save.run { await learner.setAudience(picked, goalID: goal.id) }
        } label: {
          Text("Change my plan", tableName: "Plan")
        }
        .keyboardShortcut(.defaultAction)
      } message: { picked in
        Text(
          PlanChangeEffect.audienceText(
            PlanEffect.AudienceMove(
              after: picked.rawValue, before: picked == .practitioner ? "general" : "practitioner"
            )))
      }
    }
  }

  /// Under the pick, how its new lessons are going while they're written or after writing them
  /// stopped, since its promise isn't true yet; nil once they're in.
  private func rebuild(_ value: GoalAudience.Audience, audience: GoalAudience)
    -> GoalRebuild?
  {
    guard value == audience.shown, audience.switching != nil else {
      return nil
    }

    return goal.rebuild
  }

  @ViewBuilder
  private func row(_ value: GoalAudience.Audience, audience: GoalAudience) -> some View {
    let state = rebuild(value, audience: audience)
    let words = AudiencePickWords(value: value, rebuild: state)

    if let state, state.isStopped {
      // Picked already, so the row itself does nothing; its way on is a line of its own inside the
      // pick, so it reads as the pick's.
      VStack(alignment: .leading, spacing: 8) {
        ChoiceRowLabel(isPicked: true) { words }
          .choiceTraits(.one, isPicked: true)

        StoppedRebuildAction(
          rebuild: state, isRetrying: visit.retry.isRunning, createAccount: createAccount
        ) {
          visit.retry.run { await learner.retryRebuild(goalID: goal.id) }
        }
        .audienceSaveAlert(visit.retry)
      }
      .paddedAsDividedRow()
      .pickedRow(true)
      .padsItselfAsDividedRow()
    } else {
      ChoiceRow(isPicked: audience.shown == value) {
        if value != audience.shown {
          asking = value
        }
      } words: {
        words
      }
    }
  }

  static func detail(_ value: GoalAudience.Audience) -> String {
    switch value {
    case .general:
      String(
        localized: "Lessons explain the field’s terms as they come up", table: "Plan",
        comment: "Under the choice of being new to the goal's field")
    case .practitioner:
      String(
        localized: "Lessons use the field’s terms and cases", table: "Plan",
        comment: "Under the choice of working in the goal's field")
    }
  }
}

extension View {
  fileprivate func audienceSaveAlert(_ request: VisitRequest<Bool>) -> some View {
    saveFailedAlert(
      isPresented: Binding(
        get: { request.outcome == false },
        set: { if !$0 { request.outcome = nil } }))
  }
}

/// A pick's name over what it promises, as every choice's words are; while its new lessons are
/// written, or after writing them stopped, how that's going instead, with Today's and Plan's mark.
private struct AudiencePickWords: View {
  let value: GoalAudience.Audience
  let rebuild: GoalRebuild?

  var body: some View {
    let title = Text(AudienceWords.name(value))
    let detail = Text(line)

    VStack(alignment: .leading, spacing: 2) {
      title
        .layoutPart(.label, text: title)
        .typeStyle(ChoiceWords.titleStyle)
        .foregroundStyle(Color(.foreground))

      HStack(spacing: 6) {
        if rebuild == .preparing {
          ProgressView()
            .controlSize(.mini)
            .accessibilityHidden(true)
        } else if let rebuild, rebuild.isStopped {
          StoppedRebuildMark(rebuild: rebuild)
            .imageScale(.small)
            .accessibilityHidden(true)
        }

        detail
      }
      .layoutPart(.note, text: detail)
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
  }

  private var line: String {
    rebuild?.words.map { String(localized: $0.title) } ?? PlanAudienceSection.detail(value)
  }
}

/// Lessons written for professionals, as a row on the Plan that opens the choice: a wrong call
/// costs the whole plan, so it's in sight where the plan is. Lessons for everyone say nothing, and
/// a finished plan has nothing left to adjust.
struct PlanAudienceRow: View {
  let context: PlanContext

  var body: some View {
    if context.goal.audience?.built == .practitioner, context.plan.state != .finished {
      Button {
        context.adjust(.audience)
      } label: {
        ListRow(Text(AudienceWords.name(.practitioner))) {
          RowSymbol(AudienceWords.symbol(.practitioner))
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
