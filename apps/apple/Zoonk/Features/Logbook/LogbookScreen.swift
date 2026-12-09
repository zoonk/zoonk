import SwiftUI

struct WeeklyRecap: Decodable, Equatable, Sendable {
  struct Week: Decodable, Equatable, Sendable {
    let daysStudied: [String]
    let minutes: Int
    let questions: Int
  }

  struct Comparison: Decodable, Equatable, Sendable {
    let minutes: Int
    let questions: Int
  }

  struct BuddyAte: Decodable, Equatable, Sendable {
    let fixes: Int
    let newIdeas: Int
    let reviews: Int
  }

  struct PhaseFinished: Decodable, Equatable, Sendable {
    let name: String
    let phase: Int
  }

  struct NextFocus: Decodable, Equatable, Sendable {
    let title: String
  }

  struct Turnaround: Decodable, Equatable, Sendable {
    let from: Double
    let name: String
    let to: Double
  }

  let days: [StudyWeek.Day]
  let badges: [Milestone]
  /// Every challenge won by the week's end, for the rim the week's wins reached.
  let challengeWins: Int
  let buddyAte: BuddyAte
  let comparison: Comparison
  let nextFocus: NextFocus?
  let phasesFinished: [PhaseFinished]
  let ready: Bool
  let turnaround: Turnaround?
  let week: Week
  let weekEnd: String
  let weekStart: String

  var isQuiet: Bool { !ready || week.daysStudied.isEmpty }
}

struct LogbookScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(StudySessionStore.self) private var store

  var body: some View {
    let recap = store.weeklyRecap(goalID: learner.summary.value?.activeGoalID)

    NavigationStack {
      Group {
        switch recap.state {
        case .loaded(let value):
          WeeklySummary(recap: value, learnerName: learnerName)
            .onAppear {
              UsageAnalytics.track(.logbookViewed)
            }
        case .failed(let error) where error != .unauthorized:
          PageLoadFailure {
            Label {
              Text("The summary didn't load", tableName: "Session", comment: "Load failed")
            } icon: {
              Image(systemName: "wifi.exclamationmark")
            }
          } retry: {
            await recap.refresh()
          }
        default:
          ProgressView()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      .loads(recap)
      .navigationTitle(weekRange(recap.value))
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .close) {
            dismiss()
          }
        }
      }
    }
  }

  /// The week's dates as the bar's title, as main's; the summary's name until the week is read.
  private func weekRange(_ recap: WeeklyRecap?) -> Text {
    guard let recap else {
      return Text("Weekly summary", tableName: "Session", comment: "The weekly summary's name")
    }

    return Text(PlanDate.range(from: recap.weekStart, to: recap.weekEnd, today: PlanDate.today()))
  }

  /// A guest has no name of their own: their placeholder would read "What a week, Guest!".
  private var learnerName: String? {
    guard learner.summary.value?.identity.isAnonymous != true else {
      return nil
    }

    return session.account?.user.name.split(separator: " ").first.map(String.init)
  }
}

/// Main's one screen: the week's days, the title, two numbers with what grew under one, a row for
/// each thing that happened and the next lesson. A row with nothing to count isn't drawn.
private struct WeeklySummary: View {
  @Environment(AppRouter.self) private var router
  @ScaledMetric(relativeTo: .body) private var medal = 18.0

  let recap: WeeklyRecap
  let learnerName: String?

  var body: some View {
    ZoonkList {
      Section {
        WeekRings(recap: recap)
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)

        header
      }

      if !recap.isQuiet {
        Section {
          readouts
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
        }

        Section {
          row(
            Text("New topics", tableName: "Session", comment: "New topics learned this week"),
            mark: KindMark(kind: .lesson), count: recap.buddyAte.newIdeas)
          row(
            Text("Reviews done", tableName: "Session", comment: "Reviews done this week"),
            mark: KindMark(kind: .review), count: recap.buddyAte.reviews)
          row(
            Text("Mistakes fixed", tableName: "Session", comment: "Mistakes fixed this week"),
            mark: KindMark(kind: .mistakes), count: recap.buddyAte.fixes)
          challengeWinsRow

          if let turnaround = recap.turnaround {
            ListRow(
              Text("Most improved", tableName: "Session", comment: "The topic that grew most")
            ) {
              RowSymbol("chart.line.uptrend.xyaxis")
            } trailing: {
              HStack(spacing: 12) {
                Text(
                  "\(turnaround.name)\u{00A0}· \(percent(turnaround.from)) to \(percent(turnaround.to))",
                  tableName: "Session",
                  comment:
                    "The topic that grew most, then its right answers at the week's start and end, as in Fractions · 40% to 85%"
                )
                .typeStyle(.meta)
                .foregroundStyle(.mutedForeground)
                .multilineTextAlignment(.trailing)

                chevronRoom
              }
            }
            .accessibilityElement(children: .combine)
          }
        }
      }

      if let next = recap.nextFocus {
        Section {
          ListRow(Text(next.title).fontWeight(.semibold)) {
            KindMark(kind: .lesson)
          }
          .currentRow()
        } header: {
          SectionTitle(
            Text("Up next", tableName: "Session", comment: "What the next study day starts with"))
        }
      }
    }
    .bottomBar {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text(
          "Start", tableName: "Session",
          comment: "[start-button] Closes the weekly summary and opens Today")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private var header: some View {
    VStack(alignment: .leading, spacing: 6) {
      title
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)

      if let line {
        line
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
    }
    .listRowBackground(Color.clear)
  }

  /// The week's time and questions large; under one, how much it grew over the week before: the
  /// time, or the questions when only they grew.
  private var readouts: some View {
    FlowLayout(spacing: 40, alignment: .top, rowSpacing: 16) {
      VStack(alignment: .leading, spacing: 4) {
        BigQuantity(studyDuration(minutes: recap.week.minutes))

        if recap.comparison.minutes > 0 {
          WeekGain(
            text: String(
              localized: "\(studyDuration(minutes: recap.comparison.minutes)) more",
              table: "Session",
              comment:
                "[study-duration] Under the week's study time: how much more than the week before, after an up arrow, such as “4 hr 1 min more”."
            ))
        }
      }

      VStack(alignment: .leading, spacing: 4) {
        BigQuantity(
          String(
            localized: "\(recap.week.questions) questions", table: "Session",
            comment:
              "[assessment-count] The week's questions answered, as a big number, such as “106 questions”."
          ))

        if recap.comparison.minutes <= 0, recap.comparison.questions > 0 {
          WeekGain(
            text: String(
              localized: "\(recap.comparison.questions) more", table: "Session",
              comment:
                "Under the week's questions: how many more than the week before, after an up arrow, such as “12 more”."
            ))
        }
      }
    }
  }

  private var title: Text {
    if !recap.ready {
      return Text(
        "Your first weekly summary comes this Sunday", tableName: "Session")
    }

    if recap.isQuiet {
      return Text("A quiet week", tableName: "Session")
    }

    if let learnerName {
      return Text(
        "What a week, \(learnerName)!", tableName: "Session")
    }

    return Text("What a week!", tableName: "Session")
  }

  private var line: Text? {
    if !recap.ready {
      return nil
    }

    if recap.isQuiet {
      return Text("Every week starts fresh.", tableName: "Session")
    }

    return recap.phasesFinished.first.map {
      $0.name.last.map { ".!?…".contains($0) } == true
        ? Text("You finished \($0.name)", tableName: "Session")
        : Text("You finished \($0.name).", tableName: "Session")
    }
  }

  /// The week's challenge wins beside the trophy's medal as it stood at the week's end, opening the
  /// collection.
  @ViewBuilder
  private var challengeWinsRow: some View {
    if showsChallengeWins, let tier = MedalTier(wins: recap.challengeWins) {
      Button {
        router.open(.collection)
      } label: {
        ListRow(Text(CollectionCopy.challengeWins)) {
          ChallengeMedal(tier: tier)
            .frame(width: medal, height: medal)
        } trailing: {
          Text(recap.badges.count, format: .number)
            .typeStyle(.rowTitle.monospaced())
            .foregroundStyle(Color(.foreground))
        }
        .disclosureChevron()
      }
      .accessibilityElement(children: .combine)
    }
  }

  @ViewBuilder
  private func row(_ label: Text, mark: some View, count: Int) -> some View {
    if count > 0 {
      ListRow(label) {
        mark
      } trailing: {
        HStack(spacing: 12) {
          Text(count, format: .number)
            .typeStyle(.rowTitle.monospaced())
            .foregroundStyle(Color(.foreground))

          chevronRoom
        }
      }
      .accessibilityElement(children: .combine)
    }
  }

  /// Rows beside the one that opens the collection keep its chevron's room, so their values end
  /// with its, as main's `ListRowChevronSpace`.
  @ViewBuilder
  private var chevronRoom: some View {
    if showsChallengeWins {
      DisclosureChevron(holdsRoom: true)
    }
  }

  private var showsChallengeWins: Bool {
    !recap.badges.isEmpty && MedalTier(wins: recap.challengeWins) != nil
  }

  private func percent(_ share: Double) -> String {
    share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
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

private struct WeekRings: View {
  let recap: WeeklyRecap

  @ScaledMetric(relativeTo: .title3) private var ringSize = 36.0

  var body: some View {
    let today = PlanDate.today()

    WeekDaysRow {
      ForEach(recap.days, id: \.date) { day in
        VStack(spacing: 6) {
          WeekDayRing(day: day, localDate: today, size: ringSize)
            .layoutAnchor("week-ring")

          Text(PlanDate.weekdayLetter(day.date))
            .typeStyle(.small.monospaced())
            .foregroundStyle(day.studied ? Color(.foreground) : .faint)
        }
        .weekDayMark(width: ringSize)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(PlanDate.weekdayName(day.date)))
        .accessibilityValue(
          day.studied
            ? Text("Studied", tableName: "Session", comment: "[day-status] A day studied this week")
            : Text("Not studied", tableName: "Session", comment: "A day not studied"))
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .padding(.vertical, 4)
  }
}
