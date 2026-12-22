import SwiftUI

/// What one of the learner's weeks added up to.
typealias WeeklyRecap = Components.Schemas.WeeklyRecap

/// Main's `TodayWeekSheet`: the week behind Today's row. Its time, each day's share of it, then a
/// row for each thing it added. The summary is read when the sheet opens, never with Today.
struct TodayWeekSheet: View {
  @Environment(StudySessionStore.self) private var store

  let goalID: String
  let week: StudiedWeek
  let openCollection: () -> Void

  private var seconds: Int { week.days.reduce(0) { $0 + ($1.seconds ?? 0) } }
  private var hasBegun: Bool { seconds > 0 || week.daysStudied > 0 }

  var body: some View {
    DetailsSheet(title: Text(week.title)) {
      if hasBegun {
        let recap = store.weeklyRecap(goalID: goalID, day: week.today)

        Section {
          readouts(recap)
            .listRowSeparator(.hidden)
            .loads(recap, refreshable: false)
          WeekColumns(week: week)
            .listRowSeparator(.hidden)
        }

        Section {
          added(recap)
        }
      } else {
        Section {
          WeekColumns(week: week)
            .listRowSeparator(.hidden)
        }
      }
    }
  }

  /// The week's time and questions large; under one, how much it grew over the week before: the
  /// time, or the questions when only they grew.
  private func readouts(_ resource: Resource<WeeklyRecap>) -> some View {
    let recap = resource.value
    let failed = if case .failed = resource.state { true } else { false }

    return FlowLayout(
      spacing: 40, alignment: failed ? .firstTextBaseline : .top, rowSpacing: 16
    ) {
      VStack(alignment: .leading, spacing: 4) {
        BigQuantity(studyDuration(minutes: wholeMinutes(seconds)))

        if let minutes = recap?.comparison.minutes, minutes > 0 {
          WeekGain(
            text: String(
              localized: "\(studyDuration(minutes: minutes)) more", table: "Session",
              comment:
                "[study-duration] Under the week's study time: how much more than the week before, after an up arrow, such as “4 hr 1 min more”."
            ))
        }
      }

      VStack(alignment: .leading, spacing: 4) {
        if let recap {
          BigQuantity(
            String(
              localized: "\(recap.week.questions) questions", table: "Session",
              comment:
                "[practice-count] The number of practice or challenge questions outside an exam."))
        } else if failed {
          failure { await resource.refresh() }
        } else {
          RoundedRectangle(cornerRadius: 12)
            .fill(Color.muted)
            .frame(width: 128, height: 40)
            .accessibilityHidden(true)
        }

        if let comparison = recap?.comparison, comparison.minutes <= 0, comparison.questions > 0 {
          WeekGain(
            text: String(
              localized: "\(comparison.questions) more", table: "Session",
              comment:
                "Under the week's questions: how many more than the week before, after an up arrow, such as “12 more”."
            ))
        }
      }
    }
    .layoutBlock(.readout)
  }

  private func failure(retry: @escaping () async -> Void) -> some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) {
      Text(
        "Couldn’t load the list.", tableName: "Session",
        comment: "What the week added up to didn't load; its days still show"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      Button {
        Task { await retry() }
      } label: {
        Text("Try again", tableName: "Session", comment: "Loads what the week added up to again")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }

  @ViewBuilder
  private func added(_ recap: Resource<WeeklyRecap>) -> some View {
    switch recap.state {
    case .loaded(let value):
      WeekAdded(recap: value, openCollection: openCollection)
    case .idle, .loading:
      ForEach(0..<3, id: \.self) { _ in
        ListRow(Text(verbatim: "What it added")) {
          EmptyView()
        }
        .redacted(reason: .placeholder)
        .accessibilityHidden(true)
      }
    case .failed, .empty:
      EmptyView()
    }
  }
}

/// Whole minutes, so a day with any time never reads as none.
private func wholeMinutes(_ seconds: Int) -> Int {
  Int((Double(seconds) / 60).rounded(.up))
}

/// Each day's study time as a column beside the week's longest, as the exam's mocks are drawn: blue
/// once something was finished on it.
private struct WeekColumns: View {
  let week: StudiedWeek

  @ScaledMetric(relativeTo: .body) private var barHeight = 80.0
  @ScaledMetric(relativeTo: .caption) private var labelHeight = 16.0

  var body: some View {
    let most = max(1, week.days.compactMap(\.seconds).max() ?? 0)

    HStack(alignment: .bottom, spacing: 8) {
      ForEach(week.days, id: \.date) { day in
        column(day, isToday: day.date == week.today, most: most)
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .padding(.vertical, 4)
    .layoutBlock(.graphic)
  }

  private func column(_ day: StudiedWeek.Day, isToday: Bool, most: Int) -> some View {
    let seconds = day.seconds ?? 0
    let minutes = wholeMinutes(seconds)
    let name = PlanDate.weekdayName(day.date)
    let spoken = minutes > 0 ? "\(name), \(studyDuration(minutes: minutes))" : name

    return VStack(spacing: 6) {
      Text(verbatim: minutes > 0 ? minutes.formatted(.number.locale(.appLanguage)) : "")
        .typeStyle(.small.monospaced())
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .frame(height: labelHeight)

      ZStack(alignment: .bottom) {
        Color.muted

        if minutes > 0 || day.studied {
          RoundedRectangle(cornerRadius: 8)
            .fill(day.studied ? Color.success : Color(.foreground).opacity(0.2))
            .frame(height: barHeight * max(Double(seconds) / Double(most), 0.08))
        }
      }
      .frame(height: barHeight)
      .clipShape(.rect(cornerRadius: 8))

      WeekDayLetter(date: day.date, isToday: isToday)
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: spoken))
    .accessibilityValue(StudiedDayRing.status(studied: day.studied, isToday: isToday))
  }
}

/// A gain over the week before, in progress blue after an up arrow.
private struct WeekGain: View {
  let text: String

  var body: some View {
    HStack(spacing: 4) {
      Image(systemName: "arrow.up")
        .fontWeight(.semibold)
        .accessibilityHidden(true)

      Text(verbatim: text)
    }
    .typeStyle(.data)
    .fontWeight(.medium)
    .foregroundStyle(.successText)
  }
}

/// A row with nothing to say isn't drawn, so a light week is a short list.
private struct WeekAdded: View {
  @ScaledMetric(relativeTo: .body) private var medal = MarkColumnMetrics.width

  let recap: WeeklyRecap
  let openCollection: () -> Void

  var body: some View {
    Group {
      ForEach(recap.stagesCompleted, id: \.self) { stage in
        ListRow(Text(PlanStage.name(stage))) {
          StatusMark(status: .done)
        }
        .accessibilityElement(children: .combine)
      }

      count(
        Text("New topics", tableName: "Session", comment: "New topics learned this week"),
        mark: KindMark(kind: .lesson), recap.buddyAte.newIdeas)
      count(
        Text("Reviews done", tableName: "Session", comment: "Reviews done this week"),
        mark: KindMark(kind: .review), recap.buddyAte.reviews)
      count(
        Text("Mistakes fixed", tableName: "Session", comment: "Mistakes fixed this week"),
        mark: KindMark(kind: .mistakes), recap.buddyAte.fixes)
      challengeWins

      if let turnaround = recap.turnaround {
        ListRow(
          Text(
            "\(turnaround.name)\u{00A0}· \(percent(turnaround.from)) to \(percent(turnaround.to))",
            tableName: "Session",
            comment:
              "The topic that grew most, then its right answers at the week's start and end, as in Fractions · 40% to 85%"
          )
        ) {
          RowSymbol("chart.line.uptrend.xyaxis")
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint(
          Text("Most improved", tableName: "Session", comment: "The topic that grew most"))
      }
    }
    // The other counts end where the challenge wins' does, before its chevron.
    .keepsChevronColumn(medalTier != nil)
  }

  /// The week's wins beside the trophy's medal, opening the collection.
  @ViewBuilder
  private var challengeWins: some View {
    if let tier = medalTier {
      Button(action: openCollection) {
        ListRow(Text(CollectionCopy.challengeWins)) {
          ChallengeMedal(tier: tier)
            .frame(width: medal, height: medal)
        } trailing: {
          value(Text(recap.badges.count, format: .number))
        }
        .disclosureChevron()
      }
      .tint(.primary)
      .accessibilityElement(children: .combine)
    }
  }

  private var medalTier: MedalTier? {
    recap.badges.isEmpty ? nil : MedalTier(wins: recap.challengeWins)
  }

  @ViewBuilder
  private func count(_ label: Text, mark: some View, _ count: Int) -> some View {
    if count > 0 {
      ListRow(label) {
        mark
      } trailing: {
        value(Text(count, format: .number))
      }
      .accessibilityElement(children: .combine)
    }
  }

  private func value(_ text: Text) -> some View {
    text
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
  }

  private func percent(_ share: Double) -> String {
    share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
  }
}
