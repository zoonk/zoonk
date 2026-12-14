import SwiftUI

/// Main's `PhasesMeter`: a plan's phases as one meter, a part per phase as wide as its lessons,
/// filled as far as it's done.
struct PhasesMeter: View {
  let phases: [PlanPhase]

  var body: some View {
    MeterParts(
      parts: phases.map { phase in
        MeterParts.Part(weight: phase.lessonShare * 100, fill: .phase(phase.doneShare))
      }, minimumWidth: 24)
  }
}

/// Main's `PlanSummary`: the goal's measure as the readout, with an exam's day beside it, over the
/// plan's meter. Each readout opens what it sums up.
struct PlanSummary: View {
  @Environment(PlanStore.self) private var store
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  let context: PlanContext

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline, spacing: 12) {
          standingReadout
          Spacer(minLength: 0)
          topEnd
        }

        VStack(alignment: .leading, spacing: 8) {
          standingReadout
          topEnd
        }
      }

      meter
    }
    .layoutBlock(.readout)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("Your plan at a glance", tableName: "Plan", comment: "Spoken name of the Plan's top"))
  }

  // MARK: How far

  @ViewBuilder private var standingReadout: some View {
    if let standing = standingValue {
      Button {
        context.show(.standing)
      } label: {
        standing
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
      }
      .buttonStyle(.plain)
      .accessibilityValue(lessonsDone ?? Text(verbatim: ""))
    }
  }

  /// What VoiceOver hears with a learning goal's share done: its lessons done of the plan's.
  private var lessonsDone: Text? {
    let numbers = context.plan.numbers
    guard context.goal.kind == .learn, numbers.done > 0 else { return nil }

    return Text(
      "\(numbers.done) of \(numbers.total) lessons done", tableName: "Plan",
      comment: "Spoken with the plan's share done: lessons done of the plan's lessons")
  }

  private var preparation: GoalStanding.Preparation? {
    store.standing(goalId: context.goal.id).value?.preparation
  }

  private var standingValue: AnyView? {
    switch context.goal.kind {
    case .exam:
      guard let preparation else { return nil }

      let percent = preparation.value.formatted(
        .percent.precision(.fractionLength(0)).locale(.appLanguage))

      return AnyView(
        FigureLine(
          AttributedString(
            localized: "**\(percent)** study progress", table: "Plan",
            comment:
              "The exam preparation readout on the Plan, its share drawn large, like \"14% study progress\""
          )))
    case .language:
      guard let language = store.languageStanding(goalId: context.goal.id).value else {
        return nil
      }

      if let assessment = context.plan.placementTest?.languageResult {
        let ranges = PlacementTestCopy.rangeFacts(assessment.skillRanges)

        if !ranges.isEmpty {
          return AnyView(
            Text(verbatim: ranges.joined(separator: " · "))
              .typeStyle(.readout)
              .foregroundStyle(Color(.foreground)))
        }
      }

      return AnyView(
        language.levelValue(dynamicTypeSize: dynamicTypeSize, legibility: legibilityWeight)
          .typeStyle(.momentReadout)
          .foregroundStyle(Color(.foreground)))
    case .learn:
      return AnyView(
        FigureLine(
          AttributedString(
            localized: "**\(goalProgressPercent(context.plan.numbers.share))** done",
            table: "Plan",
            comment: "How much of the plan is done, its share drawn large, like \"3% done\"")))
    case .explain:
      return nil
    }
  }

  // MARK: Beside it

  /// An exam's day, or the way to add it while nobody knows it.
  @ViewBuilder private var topEnd: some View {
    if context.goal.kind == .exam, let examDate = context.plan.examDate {
      if examDate.date != nil {
        Button {
          context.show(.examDate)
        } label: {
          ExamDateReadout(examDate: examDate)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(.isButton)
      } else {
        Button {
          context.show(.examDate)
        } label: {
          Label {
            Text("Add exam date", tableName: "Plan", comment: "Opens the exam date's sheet")
          } icon: {
            Image(systemName: "flag")
          }
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }
    }
  }

  // MARK: The meter

  /// An exam's preparation as one bar; any other plan's phases, each as wide as its lessons.
  @ViewBuilder private var meter: some View {
    if context.goal.kind == .exam {
      if let preparation {
        Meter(value: preparation.value, fill: .success)
          .accessibilityHidden(true)
      }
    } else if !context.plan.walkedPhases.isEmpty {
      VStack(alignment: .leading, spacing: 6) {
        PhasesMeter(phases: context.plan.walkedPhases)
          .accessibilityHidden(true)
        if let current = context.plan.walkedPhases.first(where: { $0.state == .current }) {
          Text(verbatim: current.usesPlaceName ? current.placeName : current.label).typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
  }
}

/// Main's `PausedRow`: a paused goal says so under its top.
struct PlanPausedRow: View {
  let context: PlanContext

  var body: some View {
    if context.isPaused {
      ListRow(
        Text(
          "Paused", tableName: "Plan",
          comment: "[status] Under the plan's top while the learner's goal is paused.")
      ) {
        Image(systemName: "pause")
      }
    }
  }
}
