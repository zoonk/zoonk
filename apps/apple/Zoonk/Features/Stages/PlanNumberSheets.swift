import SwiftUI

/// "Your preparation" / "Your progress": the number tapped, the one thing to do next, and how it's
/// worked out for who asks (main's `NumberDetails`).
struct PlanStandingSheet: View {
  @Environment(LearnStore.self) private var home
  @Environment(PlanStore.self) private var store

  let goalID: String
  let completed: (lessons: GoalPlan.Numbers, share: Double)?
  /// Closes the sheet, then opens what a row leads to.
  let leave: (AppLink) -> Void

  @State private var showsCalculation = false

  var body: some View {
    let preparation = store.standing(goalId: goalID).value?.preparation
    let syllabus = store.syllabus(goalId: goalID).value
    let subjects = syllabus?.subjects ?? []
    let lead = completed == nil ? preparation?.leadScore(subjects: subjects) : nil

    DetailsSheet(title: title) {
      Section {
        Group {
          if let completed {
            ShareReadout(share: completed.share, text: goalProgressPercent(completed.share))
          } else if let lead {
            LeadScore(part: lead)
          } else if let preparation {
            ShareReadout(share: preparation.value, text: preparation.value.formatted(.share()))
          }
        }
        // Its bar already closes it: a rule right under would be a second line.
        .listRowSeparator(.hidden, edges: .bottom)

        if completed == nil {
          WrittenRows(
            lead: lead, projection: preparation?.writtenProjection, subjects: subjects,
            openSubject: { leave(.route(.subject(subjectKey: $0))) })
        }
      }

      if let next {
        NextStopSection(stop: next) { leave(.tab(.learn)) }
      }

      Section {
        QuietFoldButton(
          label: Text(
            "How it’s calculated", tableName: "Plan",
            comment: "Shows how a plan's number is worked out"),
          isOpen: $showsCalculation)

        if showsCalculation {
          PreparationParts(
            objective: completed == nil && preparation?.writtenProjection?.combined != nil
              ? preparation?.objectiveScore : nil,
            share: lead == nil ? nil : preparation?.value,
            counts: studyCounts(syllabus, preparation), forExam: completed == nil,
            parts: preparation?.components)

          VStack(alignment: .leading, spacing: 8) {
            if completed == nil { preparation?.scoreSource }
            measureNote(preparation)
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }
    }
    .loads(home.learn, refreshable: false)
  }

  /// The stop Learn leads with in this goal; none when it leads with something else, such as the
  /// exam's day, or with lessons nobody has outlined yet.
  private var next: GoalStop? {
    guard let view = home.view, view.goal.id == goalID, view.shownCover == .stop,
      let stop = view.coverStop, stop.kind != .lesson || stop.lessonId != nil
    else { return nil }
    return stop
  }

  /// Main's `getStudyCounts`: a goal's lessons, or the topics the exam's Plan counts. An exam whose
  /// plan doesn't say which lessons teach them counts the topics its preparation measured.
  private func studyCounts(
    _ syllabus: GoalSyllabus?, _ preparation: GoalStanding.Preparation?
  ) -> StudyCounts? {
    if let lessons = completed?.lessons {
      return StudyCounts(
        unit: .lessons, studied: lessons.studied, known: lessons.known, total: lessons.total)
    }

    // The other count would show until the subjects load, and then change.
    guard let syllabus else { return nil }

    return syllabus.studyCounts
      ?? preparation.map { preparation in
        let coverage = preparation.components.coverage
        return StudyCounts(
          unit: .topics, studied: coverage.studiedSkills, known: 0, total: coverage.totalSkills)
      }
  }

  private func measureNote(_ preparation: GoalStanding.Preparation?) -> Text {
    if completed != nil {
      Text(
        "The share of your plan’s lessons you’ve studied or already knew. Right answers, what you remember and your Trickster fights show how well you know them.",
        tableName: "Plan", comment: "How the goal's progress number is worked out")
    } else if preparation?.components.mocks.holdsBackPreparation == false {
      Text(
        "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better.",
        tableName: "Plan")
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

  private var title: Text {
    completed == nil
      ? Text("Your preparation", tableName: "Plan", comment: "Title of the exam preparation sheet")
      : Text("Your progress", tableName: "Plan", comment: "Title of the goal progress sheet")
  }
}

private struct ShareReadout: View {
  let share: Double
  let text: String

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      BigQuantity(text, style: .momentReadout)

      Meter(value: share, fill: .success).accessibilityHidden(true)
    }
    .padding(.vertical, 4)
    .accessibilityElement(children: .combine)
  }
}

/// The one thing to do next, the same one Learn leads with, which it opens.
private struct NextStopSection: View {
  let stop: GoalStop
  let open: () -> Void

  var body: some View {
    Section {
      Button(action: open) {
        ListRow(stop.displayTitle) {
          stop.coverArt.mark(side: 40)
        } trailing: {
          EmptyView()
        }
        .disclosureChevron()
      }
    } header: {
      Text("Up next", tableName: "Plan", comment: "Over the next thing to study")
        .uppercaseLabel()
        .foregroundStyle(.faint)
        .accessibilityAddTraits(.isHeader)
    }
  }
}

/// What the number is made of. An exam's preparation grows with the topics studied and the answers;
/// a goal's progress lists what shows how well the learner knows its lessons too. A part with
/// nothing to show yet has no row.
private struct PreparationParts: View {
  @Environment(\.stacksContent) private var stacked
  /// What the total adds up, beside the written tests' own rows.
  let objective: ScorePart?
  let share: Double?
  let counts: StudyCounts?
  let forExam: Bool
  let parts: GoalStanding.Preparation.Parts?

  var body: some View {
    if let objective {
      row(Text(objective.name), value: Text(verbatim: objective.text))
    }

    if let share {
      row(
        Text("Study progress", tableName: "Plan", comment: "The study measure on an exam plan"),
        value: Text(share, format: .share()))
    }

    if let counts {
      switch counts.unit {
      case .lessons:
        row(Text("Lessons studied", tableName: "Plan"), value: count(counts.studied, counts.total))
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

      if !forExam, let remembered = parts.retention.value {
        row(Text("Remembered", tableName: "Plan"), value: Text(remembered, format: .share()))
      }

      if !forExam, parts.mocks.taken > 0 {
        tests(parts.mocks)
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
    AccessibilityStack(alignment: .firstTextBaseline, spacing: 4) {
      title.foregroundStyle(.mutedForeground)
      if !stacked { Spacer(minLength: 8) }
      value.typeStyle(.data).foregroundStyle(Color(.foreground))
    }
    .accessibilityElement(children: .combine)
  }

  private func count(_ done: Int, _ total: Int) -> Text {
    Text(
      "\(done) of \(total)", tableName: "Plan",
      comment: "A count against its total, such as lessons studied of the plan's lessons")
  }
}

extension GoalStanding.Preparation {
  /// What the exam's likely score is read from, or what it still waits for (main's
  /// `useScoreSource`).
  fileprivate var scoreSource: Text? {
    if writtenProjection?.objective != nil {
      switch writtenProjection?.objectiveSource {
      case "short": return shorterMocks
      case "full": return Text("From full mock exams", tableName: "Plan")
      default: break
      }
    }

    guard let estimatedScore else {
      let waits =
        estimatesScore != false && components.mocks.kind == "mockExams"
        && components.mocks.taken > 0
      return waits
        ? Text(
          "Answer more mock exam questions across subjects to get an estimated score.",
          tableName: "Plan")
        : nil
    }

    if components.mocks.kind == "fullReviews" {
      return Text("Based on \(estimatedScore.mocks) reviews of every topic", tableName: "Plan")
    }
    if estimatedScore.mocks == 1 {
      return Text("Based on your last mock exam", tableName: "Plan")
    }
    return Text("Based on your last \(estimatedScore.mocks) mock exams", tableName: "Plan")
  }

  private var shorterMocks: Text {
    switch estimatedScore?.mocks {
    case nil: Text("From shorter mock exams", tableName: "Plan")
    case 1: Text("From your last shorter mock exam", tableName: "Plan")
    case let mocks?: Text("From your last \(mocks) shorter mock exams", tableName: "Plan")
    }
  }
}
