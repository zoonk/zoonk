import SwiftUI

/// A written part's page: where the learner stands in points, how the answers move, and each answer
/// (main's `SubjectWrittenScore`).
struct SubjectWrittenSections: View {
  let written: GoalPlan.WrittenPractice.Subject

  var body: some View {
    switch written.shownScale {
    case .points:
      SubjectWrittenPoints(
        points: written.points, decimals: written.points.decimals ?? written.decimals)
    case .levels:
      SubjectWrittenLevels(points: written.points)
    }
    SubjectWrittenTrend(samples: Array(written.trend.suffix(4)))
    SubjectWrittenAnswers(answers: written.answers)
  }
}

/// No points estimate for this test yet: how answers are graded, instead of "not measured".
private struct SubjectWrittenLevels: View {
  let points: WrittenPartPoints

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        Text(
          "Your answers are graded by level. A points estimate isn’t available for this test yet.",
          tableName: "Plan")
        if let minimum = points.minimum {
          Text(minimumText(minimum, max: points.max))
        }
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    }
  }
}

/// The part's estimated points, its own minimum, and each question's share of them.
private struct SubjectWrittenPoints: View {
  let points: WrittenPartPoints
  let decimals: Int?

  /// One question is the part itself, and with none measured the headline already says so.
  private var showsTasks: Bool {
    points.tasks.count > 1 && points.tasks.contains { $0.range != nil }
  }

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        Text("Estimated score", tableName: "Plan")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)

        if let range = points.range {
          PointsReadout(range: range, max: points.max, decimals: decimals)
        } else {
          Text("Not measured yet", tableName: "Plan")
            .typeStyle(.stepHeading)
        }

        if let max = points.max {
          let minimum = points.minimum.flatMap { minimumShare($0, max: max) }.map { $0 * max }

          RangeBar(range: points.range, max: max, minimum: minimum)
        }

        if points.range != nil, points.minimumPoints != nil,
          points.standing == .met || points.standing == .unmeasured
        {
          WrittenStandingLine(part: points)
            .typeStyle(.note)
        } else if let minimum = points.minimum {
          let text = Text(minimumText(minimum, max: points.max))

          if points.range != nil {
            MinimumLegend(text)
          } else {
            text.typeStyle(.note).foregroundStyle(.mutedForeground)
          }
        }
      }
      .padding(.vertical, 4)

      ForEach(showsTasks ? points.tasks : []) { task in
        LabeledContent {
          if let range = task.range, let max = task.max {
            Text(verbatim: WritingLabels.range(range, of: max, decimals: decimals))
              .typeStyle(.data)
              .foregroundStyle(Color(.foreground))
          } else {
            Text("Not measured yet", tableName: "Plan")
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        } label: {
          Text(WritingLabels.taskName(task.writingTask, title: task.name))
        }
      }
    }
  }
}

/// Where a minimum falls on a scale, as a share of it.
private func minimumShare(_ minimum: PointsMinimum, max: Double) -> Double? {
  minimum.unit == .percent ? minimum.value / 100 : max > 0 ? minimum.value / max : nil
}

/// One small bar per answer, oldest first, the latest in full color.
private struct SubjectWrittenTrend: View {
  let samples: [GoalPlan.WrittenPractice.Subject.Sample]

  var body: some View {
    if let latest = samples.last {
      Section {
        row(
          Text("Content", tableName: "Essay"),
          values: samples.map(\.contentShare), last: share(latest.contentShare))
        row(
          Text(
            "Presentation and structure", tableName: "Plan"),
          values: samples.map(\.presentationShare), last: share(latest.presentationShare))
        row(
          Text("Language errors", tableName: "Essay"),
          values: samples.map { Double($0.errors) },
          last: WritingLabels.errors(latest.errors))
      } header: {
        SectionTitle(
          Text("Your progress", tableName: "Plan", comment: "How written answers move")
        ) {
          Text(
            "Latest answer", tableName: "Plan",
            comment: "The numbers beside each trend are for the latest graded answer"
          )
          .typeStyle(.data)
        }
      }
    }
  }

  private func share(_ value: Double?) -> String {
    value.map(WritingLabels.share) ?? ""
  }

  @ViewBuilder
  private func row(_ label: Text, values: [Double?], last: String) -> some View {
    if values.contains(where: { $0 != nil }) {
      LabeledContent {
        HStack(spacing: 12) {
          TrendBars(values: values)
          Text(verbatim: last)
            .typeStyle(.data)
            .foregroundStyle(Color(.foreground))
            .frame(minWidth: 56, alignment: .trailing)
        }
      } label: {
        label
      }
    }
  }
}

private struct TrendBars: View {
  let values: [Double?]
  @ScaledMetric(relativeTo: .footnote) private var height = 20.0

  var body: some View {
    let shares = writtenTrendBarShares(values)

    if !shares.isEmpty {
      HStack(alignment: .bottom, spacing: 2) {
        ForEach(Array(shares.enumerated()), id: \.offset) { index, share in
          RoundedRectangle(cornerRadius: 2, style: .continuous)
            .fill(
              values[index] == nil
                ? Color.surface3
                : index == shares.count - 1 ? Color.success : Color.success.opacity(0.4)
            )
            .frame(width: 6, height: height * share)
        }
      }
      .frame(height: height, alignment: .bottom)
      .accessibilityHidden(true)
    }
  }
}

func writtenTrendBarShares(_ values: [Double?]) -> [Double] {
  guard values.count >= 2 else { return [] }

  let peak = max(1, values.compactMap(\.self).max() ?? 0)
  return values.map { max(0.2, ($0 ?? 0) / peak) }
}

/// Each first answer, which opens as its result was read.
private struct SubjectWrittenAnswers: View {
  @Environment(AppRouter.self) private var router

  let answers: [GoalPlan.WrittenPractice.Subject.Answer]

  var body: some View {
    if !answers.isEmpty {
      Section {
        ForEach(answers) { answer in
          Button {
            router.open(.writingAnswer(attemptId: answer.attemptId))
          } label: {
            ListRow(
              Text(answer.title),
              description: criteriaResult(answer).map { result in
                Text(result.shown).accessibilityLabel(result.said)
              },
              descriptionFacts: facts(answer)
            ) {
              EmptyView()
            } trailing: {
              if let result = pointsResult(answer) {
                Text(verbatim: result.shown)
                  .accessibilityLabel(result.said)
                  .typeStyle(.data)
                  .foregroundStyle(Color(.foreground))
              }
            }
            .disclosureChevron()
          }
        }
      } header: {
        SectionTitle(Text("Your answers", tableName: "Plan")) {
          Text(verbatim: "\(answers.count)")
            .typeStyle(.data)
        }
      }
    }
  }

  /// The server's count of the lines sent, against the question's limit when it has one.
  private func lineFact(_ answer: GoalPlan.WrittenPractice.Subject.Answer) -> String? {
    switch (answer.estimatedLines, answer.lines) {
    case (nil, nil):
      nil
    case (nil, let limit?):
      String(localized: "\(limit) lines", table: "Plan", comment: "A written question's line limit")
    case (let used?, nil):
      String(
        localized: "about \(used) lines", table: "Essay",
        comment: "An answer's estimated handwritten lines")
    case (let used?, let limit?):
      String(
        localized: "about \(used) of \(limit) lines", table: "Essay")
    }
  }

  private typealias Answer = GoalPlan.WrittenPractice.Subject.Answer

  private func pointsResult(_ answer: Answer) -> (shown: String, said: String)? {
    guard let range = answer.range else { return nil }

    return versions(
      first: WritingLabels.range(range, decimals: answer.decimals, headline: true),
      after: answer.latestRewrite.flatMap { rewrite in
        rewrite.range.map {
          WritingLabels.range($0, decimals: rewrite.decimals, headline: true)
        }
      })
  }

  /// A levels answer's result, on its own line: as a trailing value it would squeeze the title.
  private func criteriaResult(_ answer: Answer) -> (shown: String, said: String)? {
    guard let criteria = answer.criteria, answer.range == nil else { return nil }

    return versions(
      first: String(criteria.complete),
      after: answer.latestRewrite?.criteria.map { String($0.complete) }
    ) { complete in
      String(
        localized: "\(complete) of \(criteria.total) criteria complete",
        table: "Plan",
        comment:
          "A past written answer graded by level: how many of its criteria were fully met, out of all of them."
      )
    }
  }

  /// "2 → 21": the first draft, then its latest rewrite. VoiceOver hears which is which.
  private func versions(
    first: String, after: String?, format: (String) -> String = { $0 }
  ) -> (shown: String, said: String) {
    guard let after else { return (format(first), format(first)) }

    let firstDraft = String(localized: "First draft", table: "Essay")
    let afterFeedback = String(localized: "After feedback", table: "Essay")
    return (
      format("\(first) → \(after)"),
      "\(firstDraft): \(format(first)). \(afterFeedback): \(format(after))"
    )
  }

  private func facts(_ answer: GoalPlan.WrittenPractice.Subject.Answer) -> [String] {
    [
      answer.unit == .drill ? WritingLabels.taskTitle(unit: .drill, task: nil, fallback: nil) : nil,
      lineFact(answer),
      answer.versions > 1
        ? String(
          localized: "\(answer.versions) versions", table: "Plan",
          comment: "How many times an answer was written")
        : nil,
      PlanDate.text(answer.date, today: PlanDate.today()),
    ].compactMap(\.self)
  }

}
