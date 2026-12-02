import SwiftUI

/// Any learning day counts, a day of only reviews or practice too.
struct ActivityStatsView: View {
  @Environment(ProgressStore.self) private var progress

  var body: some View {
    StatsContent(
      state: progress.activity.state,
      hasNumbers: { $0.summary.learningDays > 0 },
      retry: { await progress.activity.refresh() }
    ) { activity in
      ActivityPeriods(days: activity.days)
    }
    .loads(progress.activity)
  }
}

enum ActivityPeriod: CaseIterable, Hashable {
  case month
  case quarter
  case year

  /// Calendar weeks, the current one included.
  var weeks: Int {
    switch self {
    case .month: 5
    case .quarter: 13
    case .year: 53
    }
  }

  var title: Text {
    switch self {
    case .month:
      Text("Past month", tableName: "Progress", comment: "Activity's period: the last five weeks")
    case .quarter:
      Text("Past 3 months", tableName: "Progress", comment: "Activity's period: the last 13 weeks")
    case .year:
      Text("Past year", tableName: "Progress", comment: "Activity's period: the last 53 weeks")
    }
  }

  /// The last `weeks` calendar weeks of `days`, which start on a Sunday, so a view starts on one.
  func days(_ days: [ActivityProgressDay]) -> [ActivityProgressDay] {
    guard !days.isEmpty else { return [] }
    let currentWeekStart = (days.count - 1) / 7 * 7
    return Array(days[max(0, currentWeekStart - (weeks - 1) * 7)...])
  }
}

/// Main's `ActivityPeriods`: the same page over a month, three months or a year, the menu beside
/// the readout picking one.
private struct ActivityPeriods: View {
  let days: [ActivityProgressDay]

  @State private var period = ActivityPeriod.month

  var body: some View {
    let shown = period.days(days)
    let studied = shown.filter { $0.lessonCompletions > 0 }

    VStack(alignment: .leading, spacing: 16) {
      HStack(alignment: .lastTextBaseline, spacing: 12) {
        DaysStudied(days: studied.count)
          .frame(maxWidth: .infinity, alignment: .leading)

        Menu {
          Picker(selection: $period) {
            ForEach(ActivityPeriod.allCases, id: \.self) { item in
              item.title.tag(item)
            }
          } label: {
            EmptyView()
          }
        } label: {
          HStack(spacing: 4) {
            period.title
            Image(systemName: "chevron.down").imageScale(.small)
          }
          .typeStyle(.smallButton)
          .foregroundStyle(Color(.foreground))
        }
        .accessibilityLabel(
          Text("Period", tableName: "Progress", comment: "Names Activity's menu of periods")
        )
        .accessibilityValue(period.title)
      }

      if period == .year {
        ActivityCalendar(days: shown)
      } else {
        VStack(alignment: .leading, spacing: 12) {
          ActivityWeeks(days: shown, label: period.title, size: period == .month ? .page : .row)
        }
      }
    }

    ActivityTotals(
      lessons: studied.reduce(0) { $0 + $1.lessonCompletions },
      seconds: studied.reduce(0) { $0 + $1.timeSpentSeconds })
  }
}

/// What the studied days add up to, under their calendar.
private struct ActivityTotals: View {
  let lessons: Int
  let seconds: Int

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      Divider()

      FlowLayout(spacing: 40) {
        BigQuantity(
          String(
            localized: "\(lessons) lessons", table: "Progress", locale: .appLanguage,
            comment: "Activity's total of lessons finished in the period"))
        BigQuantity(progressLearningTime(seconds))
      }
    }
  }
}

/// A month or three as a row a week, today outlined.
private struct ActivityWeeks: View {
  let days: [ActivityProgressDay]
  let label: Text
  let size: WeekGrid.Size

  var body: some View {
    let maximumSeconds = days.map(\.timeSpentSeconds).max() ?? 0
    let today = PlanDate.today()

    VStack(alignment: .leading, spacing: 12) {
      WeekGrid(
        days: days.map { $0.calendarDay(maximumSeconds: maximumSeconds, today: today) },
        shades: ActivityCalendar.shades, label: label, size: size)

      ActivityLegend()
        .frame(maxWidth: 448, alignment: .trailing)
    }
  }
}

/// What a darker day means.
private struct ActivityLegend: View {
  var body: some View {
    HStack(spacing: 4) {
      Text("Study time", tableName: "Progress")
        .foregroundStyle(Color(.foreground))
        .padding(.trailing, 4)
      Text("Less", tableName: "Progress")

      ForEach(ActivityCalendar.shades.indices, id: \.self) { index in
        RoundedRectangle(cornerRadius: 2, style: .continuous)
          .fill(ActivityCalendar.shades[index])
          .frame(width: 10, height: 10)
      }

      Text("More", tableName: "Progress")
    }
    .typeStyle(.small)
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text("Activity from less to more", tableName: "Progress"))
  }
}

struct ActivityCalendar: View {
  let days: [ActivityProgressDay]

  /// Blue means studied, as everywhere in the app.
  static let shades = [
    Color.surface3, Color.success.opacity(0.25), Color.success.opacity(0.45),
    Color.success.opacity(0.7), Color.success,
  ]

  var body: some View {
    let maximumSeconds = days.map(\.timeSpentSeconds).max() ?? 0
    let today = PlanDate.today()

    StatsCalendar(
      gridLabel: Text(
        "Activity by day", tableName: "Progress"),
      legendTitle: Text(
        "Study time", tableName: "Progress",
        comment:
          "Names the legend of a calendar of study days: a darker square means more minutes studied that day."
      ),
      legendLabel: Text(
        "Activity from less to more", tableName: "Progress",
        comment:
          "Legend of a heatmap, from the lightest to the darkest squares."),
      low: Text(
        "Less", tableName: "Progress",
        comment:
          "The light end of a heatmap's legend: less activity."),
      high: Text(
        "More", tableName: "Progress",
        comment:
          "The dark end of a heatmap's legend: more activity."),
      shades: Self.shades,
      days: days.map { $0.calendarDay(maximumSeconds: maximumSeconds, today: today) },
      chartTitle: String(
        localized: "Activity by day", table: "Progress",
        comment: "Spoken name of the study days calendar"),
      valueText: { progressLearningTime(Int(($0 * 60).rounded())) },
      chartSummary: { visibleDays, months in
        let studied = visibleDays.count(where: { $0.step > 0 })
        return studied == 0
          ? String(
            localized: "No study in the past \(months) months", table: "Progress",
            locale: .appLanguage)
          : String(
            localized: "\(studied) study days in the past \(months) months", table: "Progress",
            locale: .appLanguage)
      })
  }
}

extension ActivityProgressDay {
  /// Shaded and played by minutes studied, as main's calendar is.
  func calendarDay(maximumSeconds: Int, today: String) -> CalendarDay {
    CalendarDay(
      date: date,
      step: CalendarSteps.activity(
        studied: lessonCompletions > 0, seconds: timeSpentSeconds,
        maximumSeconds: maximumSeconds),
      detail: ChartPointDetail(label: PlanDate.text(date.id, today: today), value: studyDetail),
      value: Double(timeSpentSeconds) / 60)
  }

  /// Main's day detail: the time studied, then the lessons finished.
  var studyDetail: String {
    if lessonCompletions == 0 {
      return String(
        localized: "No study", table: "Progress", comment: "A calendar day without study")
    }

    let time = timeSpentSeconds > 0 ? progressLearningTime(timeSpentSeconds) : nil
    let lessons = String(
      localized: "\(lessonCompletions) lessons", table: "Progress", locale: .appLanguage)

    return [time, lessons].compactMap(\.self).joinedFacts()
  }
}
