import SwiftUI

/// "Your preparation" / "Your progress": the number tapped, with its meter, and what it's made of.
struct PlanStandingSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(PlanStore.self) private var store

  let context: PlanContext

  var body: some View {
    ZoonkList {
      if context.goal.kind == .exam,
        let preparation = store.standing(goalId: context.goal.id).value?.preparation
      {
        let projection = preparation.writtenProjection
        let scoreFirst =
          preparation.estimatedScore != nil || projection?.objective != nil
          || projection?.parts.contains(where: { $0.range != nil }) == true
        if scoreFirst { estimates(preparation) }

        readout(
          share: preparation.value,
          text: preparation.value.formatted(
            .percent.precision(.fractionLength(0)).locale(.appLanguage)),
          scoreFirst: scoreFirst)

        if !scoreFirst { estimates(preparation) }

        if !preparation.areas.isEmpty {
          Section {
            ForEach(preparation.areas) { area in
              VStack(alignment: .leading, spacing: 6) {
                LabeledContent {
                  Text(area.preparation, format: .percent.precision(.fractionLength(0)))
                    .monospacedDigit()
                } label: {
                  Text(area.title)
                }

                Meter(value: area.preparation, fill: .success)
                  .accessibilityHidden(true)
              }
              .accessibilityElement(children: .combine)
            }
          } header: {
            SectionTitle(
              Text(
                "By subject", tableName: "Plan",
                comment: "Section of the preparation of each subject"))
          }
        }

        calculated(
          preparation.components.mocks.kind == "fullReviews"
            ? Text(
              "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you review every topic once.",
              tableName: "Plan")
            : Text(
              "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you take a mock exam.",
              tableName: "Plan", comment: "How the exam preparation number is worked out"))
      } else {
        let lessons = context.plan.numbers
        let standing = store.standing(goalId: context.goal.id).value

        readout(share: lessons.share, text: goalProgressPercent(lessons.share))

        ProgressParts(lessons: lessons, parts: standing?.preparation?.components)

        if let standing, let preparation = standing.preparation {
          NextSteps(
            lessonsLeft: standing.stillNeeded.left, fading: preparation.skills.fading,
            fights: preparation.components.mocks.taken)
        }

        calculated(
          Text(
            "The share of your plan’s lessons you’ve studied or already knew. Right answers, what you remember and your Trickster fights show how well you know them.",
            tableName: "Plan", comment: "How the goal's progress number is worked out"))
      }
    }
    .navigationTitle(title)
    .toolbarTitleDisplayMode(.inline)
    .sheetClose { dismiss() }
  }

  @ViewBuilder
  private func estimates(_ preparation: GoalStanding.Preparation) -> some View {
    if let projection = preparation.writtenProjection {
      WrittenProjectionSections(
        projection: projection, goalId: context.goal.id,
        mocks: preparation.estimatedScore?.mocks,
        recentSource: preparation.estimatedScore.map { estimateSource($0, preparation) })
    } else if let score = preparation.estimatedScore {
      Section {
        VStack(alignment: .leading, spacing: 4) {
          PreparationLabel(Text("Estimated score", tableName: "Plan"))
          BigQuantity(PlanScore.range(low: score.low, high: score.high, scale: score.scale))
          estimateSource(score, preparation).typeStyle(.note).foregroundStyle(.mutedForeground)
        }
        .accessibilityElement(children: .combine)
      }
    } else if preparation.components.mocks.kind == "mockExams",
      preparation.components.mocks.taken > 0
    {
      Section {
        Text(
          "Answer more mock exam questions across subjects to get an estimated score.",
          tableName: "Plan"
        )
        .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func estimateSource(
    _ score: GoalStanding.Preparation.Estimate, _ preparation: GoalStanding.Preparation
  ) -> Text {
    if preparation.components.mocks.kind == "fullReviews" {
      return Text("Based on \(score.mocks) reviews of every topic", tableName: "Plan")
    }
    if score.mocks == 1 {
      return Text("Based on your last mock exam", tableName: "Plan")
    }
    return Text("Based on your last \(score.mocks) mock exams", tableName: "Plan")
  }

  private func readout(share: Double, text: String, scoreFirst: Bool = false) -> some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        if context.goal.kind == .exam {
          PreparationLabel(
            Text("Study progress", tableName: "Plan", comment: "The study measure on an exam plan"))
        }
        BigQuantity(text, style: scoreFirst ? .section : .momentReadout)

        Meter(value: share, fill: .success)
          .accessibilityHidden(true)
      }
      .padding(.vertical, 4)
      .accessibilityElement(children: .combine)
    }
  }

  private func calculated(_ explanation: Text) -> some View {
    Section {
      DisclosureGroup {
        explanation
          .foregroundStyle(.mutedForeground)
      } label: {
        Text(
          "How it’s calculated", tableName: "Plan",
          comment: "Shows how a plan's number is worked out")
      }
    }
  }

  private var title: Text {
    context.goal.kind == .exam
      ? Text("Your preparation", tableName: "Plan", comment: "Title of the exam preparation sheet")
      : Text("Your progress", tableName: "Plan", comment: "Title of the goal progress sheet")
  }
}

/// What a goal's progress is made of (main's `PreparationParts`). A part with nothing to show yet has
/// no row.
private struct ProgressParts: View {
  let lessons: GoalPlan.Numbers
  let parts: GoalStanding.Preparation.Parts?

  var body: some View {
    Section {
      row(
        Text("Lessons studied", tableName: "Plan"), value: count(lessons.studied, lessons.total))

      if lessons.known > 0 {
        row(
          Text("Lessons you already knew", tableName: "Plan"),
          value: count(lessons.known, lessons.total))
      }

      if let parts {
        if parts.mastery.value != nil {
          row(
            Text(
              "Right answers", tableName: "Plan",
              comment: "[accuracy-rate] The share of answers that were correct."),
            value: count(parts.mastery.correct, parts.mastery.answered))
        }

        if let remembered = parts.retention.value {
          row(
            Text("Remembered", tableName: "Plan"),
            value: Text(remembered, format: .percent.precision(.fractionLength(0))))
        }

        if parts.mocks.taken > 0 {
          row(
            Text("Trickster fights", tableName: "Plan"),
            value: Text(parts.mocks.taken, format: .number))
        }
      }
    }
  }

  private func row(_ title: Text, value: Text) -> some View {
    LabeledContent {
      value.monospacedDigit()
    } label: {
      title
    }
  }

  private func count(_ done: Int, _ total: Int) -> Text {
    Text(
      "\(done) of \(total)", tableName: "Plan",
      comment: "A count against its total, such as lessons studied of the plan's lessons")
  }
}

/// Main's `StillNeeded`: at most two steps toward the goal, the fight's last.
private struct NextSteps: View {
  private struct Step: Identifiable {
    let kind: LearnKind
    let title: Text
    var detail: Text?

    var id: LearnKind { kind }
  }

  private static let mostShown = 2

  let lessonsLeft: Int
  let fading: Int
  let fights: Int

  private var steps: [Step] {
    var steps: [Step] = []

    if lessonsLeft > 0 {
      steps.append(
        Step(kind: .lesson, title: Text("Keep going with your lessons", tableName: "Plan")))
    }

    if fading > 0 {
      steps.append(
        Step(
          kind: .review, title: Text("Review what you’re starting to forget", tableName: "Plan"),
          detail: Text("\(fading) topics, in your next reviews", tableName: "Plan")))
    }

    if fights == 0 {
      steps.append(Step(kind: .challenge, title: Text("Face the Trickster", tableName: "Plan")))
    }

    return Array(steps.prefix(Self.mostShown))
  }

  var body: some View {
    if !steps.isEmpty {
      Section {
        ForEach(steps) { step in
          ListRow(step.title, description: step.detail) {
            KindMark(kind: step.kind)
          }
          .accessibilityElement(children: .combine)
        }
      } header: {
        SectionTitle(
          Text(
            "Next", tableName: "Plan",
            comment:
              "[next-steps-heading] A section heading over the next steps toward the learner's goal, such as \"Take your first mock exam\". Not a button."
          ))
      }
    }
  }
}

struct PreparationLabel: View {
  let title: Text

  init(_ title: Text) {
    self.title = title
  }

  var body: some View {
    title.uppercaseLabel().foregroundStyle(.faint)
  }
}
