import SwiftUI

/// "Your preparation" / "Your progress": the number tapped, with its meter, and what it's made of.
struct PlanStandingSheet: View {
  @Environment(PlanStore.self) private var store

  /// Core keeps an exam's study progress under this share until its first mock exam or full review.
  private static let untestedLimit = 0.75

  let context: PlanContext

  private var forExam: Bool { context.goal.kind == .exam }

  var body: some View {
    let standing = store.standing(goalId: context.goal.id).value
    let preparation = standing?.preparation
    let scoreFirst = forExam && preparation?.leadsWithScore == true

    DetailsSheet(title: title) {
      if scoreFirst, let preparation { estimates(preparation) }

      if !forExam {
        let share = context.plan.numbers.share
        readout(share: share, text: goalProgressPercent(share))
      } else if let preparation {
        readout(
          share: preparation.value,
          text: preparation.value.formatted(
            .percent.precision(.fractionLength(0)).locale(.appLanguage)),
          scoreFirst: scoreFirst,
          limit: preparation.components.mocks.holdsBackPreparation ? Self.untestedLimit : nil)
      }

      if forExam, !scoreFirst, let preparation { estimates(preparation) }

      PreparationParts(counts: studyCounts(preparation), parts: preparation?.components)

      if let standing, let preparation {
        NextSteps(
          forExam: forExam, skillsLeft: standing.stillNeeded.left,
          fading: preparation.skills.fading, tests: preparation.components.mocks)
      }

      calculated(measureNote(preparation))
    }
  }

  /// Main's `getStudyCounts`: a goal's lessons, or the topics the exam's Plan counts. An exam whose
  /// plan doesn't say which lessons teach them counts the topics its preparation measured.
  private func studyCounts(_ preparation: GoalStanding.Preparation?) -> StudyCounts? {
    guard forExam else {
      let lessons = context.plan.numbers
      return StudyCounts(
        unit: .lessons, studied: lessons.studied, known: lessons.known, total: lessons.total)
    }

    // The other count would show until the subjects load, and then change.
    guard let syllabus = store.syllabus(goalId: context.goal.id).value else { return nil }

    return syllabus.studyCounts
      ?? preparation.map { preparation in
        let coverage = preparation.components.coverage
        return StudyCounts(
          unit: .topics, studied: coverage.studiedSkills, known: 0, total: coverage.totalSkills)
      }
  }

  private func measureNote(_ preparation: GoalStanding.Preparation?) -> Text {
    if !forExam {
      Text(
        "The share of your plan’s lessons you’ve studied or already knew. Right answers, what you remember and your Trickster fights show how well you know them.",
        tableName: "Plan", comment: "How the goal's progress number is worked out")
    } else if preparation?.components.mocks.kind == "fullReviews" {
      Text(
        "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you review every topic once.",
        tableName: "Plan")
    } else {
      Text(
        "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you take a mock exam.",
        tableName: "Plan", comment: "How the exam preparation number is worked out")
    }
  }

  @ViewBuilder
  private func estimates(_ preparation: GoalStanding.Preparation) -> some View {
    if let projection = preparation.writtenProjection {
      WrittenProjectionSections(
        projection: projection, goalId: context.goal.id,
        estimatesScore: preparation.estimatesScore != false,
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
    } else if preparation.estimatesScore != false,
      preparation.components.mocks.kind == "mockExams",
      preparation.components.mocks.taken > 0
    {
      Section {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          KindDot(kind: .mock)
          Text(
            "Answer more mock exam questions across subjects to get an estimated score.",
            tableName: "Plan"
          )
          .foregroundStyle(.mutedForeground)
        }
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

  private func readout(
    share: Double, text: String, scoreFirst: Bool = false, limit: Double? = nil
  ) -> some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        if forExam {
          PreparationLabel(
            Text("Study progress", tableName: "Plan", comment: "The study measure on an exam plan"))
        }
        BigQuantity(text, style: scoreFirst ? .section : .momentReadout)

        Meter(value: share, fill: .success)
          .overlay {
            if let limit { MeterTick(share: limit) }
          }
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
    forExam
      ? Text("Your preparation", tableName: "Plan", comment: "Title of the exam preparation sheet")
      : Text("Your progress", tableName: "Plan", comment: "Title of the goal progress sheet")
  }
}

/// What the number is made of (main's `PreparationParts`). A part with nothing to show yet has no
/// row.
private struct PreparationParts: View {
  let counts: StudyCounts?
  let parts: GoalStanding.Preparation.Parts?

  var body: some View {
    Section {
      if let counts {
        switch counts.unit {
        case .lessons:
          row(
            Text("Lessons studied", tableName: "Plan"), value: count(counts.studied, counts.total))
          if counts.known > 0 {
            row(
              Text("Lessons you already knew", tableName: "Plan"),
              value: count(counts.known, counts.total))
          }
        case .topics:
          row(Text("Topics studied", tableName: "Plan"), value: count(counts.studied, counts.total))
          if counts.known > 0 {
            row(
              Text("Topics you already knew", tableName: "Plan"),
              value: count(counts.known, counts.total))
          }
        }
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
          tests(parts.mocks)
        }
      }
    }
  }

  @ViewBuilder
  private func tests(_ mocks: GoalStanding.Preparation.Parts.Mocks) -> some View {
    let taken = Text(mocks.taken, format: .number)

    switch mocks.kind {
    case "fullReviews":
      row(
        Text("Reviews of every topic", tableName: "Plan"),
        value: Text(
          "\(mocks.taken) done", tableName: "Plan",
          comment:
            "[review-count] How many reviews of every topic the learner has done, beside the label \"Reviews of every topic\". The count is of reviews."
        ))
    case "mockExams":
      row(Text("Mock exams", tableName: "Plan"), value: taken)
    case "weeklyChallenges":
      row(Text("Trickster fights", tableName: "Plan"), value: taken)
    default: EmptyView()
    }
  }

  private func row(_ title: Text, value: Text) -> some View {
    LabeledContent {
      value.typeStyle(.data).foregroundStyle(Color(.foreground))
    } label: {
      title.foregroundStyle(.mutedForeground)
    }
  }

  private func count(_ done: Int, _ total: Int) -> Text {
    Text(
      "\(done) of \(total)", tableName: "Plan",
      comment: "A count against its total, such as lessons studied of the plan's lessons")
  }
}

/// Main's `StillNeeded`: at most two steps toward the goal, its test's last. Only the first mock
/// exam opens something: the exam's page.
private struct NextSteps: View {
  private struct Step {
    let title: Text
    var count: Int?
    var opensExam = false
  }

  private static let mostShown = 2

  let forExam: Bool
  let skillsLeft: Int
  let fading: Int
  let tests: GoalStanding.Preparation.Parts.Mocks

  var body: some View {
    let steps = steps.prefix(Self.mostShown)

    if !steps.isEmpty {
      Section {
        ForEach(Array(steps.enumerated()), id: \.offset) { _, step in
          if step.opensExam {
            PlanRouteLink(route: .exam()) {
              ListRow(step.title) {
                KindMark(kind: .mock)
              }
            }
          } else {
            ListRow(step.title) {
              EmptyView()
            } trailing: {
              if let count = step.count {
                Text(count, format: .number).foregroundStyle(Color(.foreground))
              }
            }
            .accessibilityElement(children: .combine)
          }
        }
      } header: {
        PreparationLabel(
          Text(
            "Next", tableName: "Plan",
            comment:
              "[next-steps-heading] A section heading over the next steps toward the learner's goal, such as \"Take your first mock exam\". Not a button."
          )
        )
        .accessibilityAddTraits(.isHeader)
      }
    }
  }

  private var steps: [Step] {
    var steps: [Step] = []

    if skillsLeft > 0 {
      steps.append(
        Step(
          title: forExam
            ? Text("Study the topics that count most", tableName: "Plan")
            : Text("Keep going with your lessons", tableName: "Plan")))
    }

    if fading > 0 {
      steps.append(
        Step(
          title: Text("Review what you’re starting to forget", tableName: "Plan"),
          count: fading))
    }

    if tests.taken == 0, let test {
      steps.append(test)
    }

    return steps
  }

  private var test: Step? {
    switch tests.kind {
    case "fullReviews":
      Step(title: Text("Review every topic once", tableName: "Plan"))
    case "mockExams":
      Step(
        title: Text("Take your first mock exam", tableName: "Plan"), opensExam: forExam)
    case "weeklyChallenges":
      Step(title: Text("Face the Trickster", tableName: "Plan"))
    default: nil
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
