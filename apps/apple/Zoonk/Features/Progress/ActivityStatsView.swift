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
      VStack(alignment: .leading, spacing: 16) {
        DaysStudied(days: activity.summary.learningDays)
        ActivityCalendar(days: activity.days)
      }

      ActivityTotals(
        lessons: activity.summary.totalLessonCompletions,
        seconds: activity.summary.totalLearningSeconds)
    }
    .loads(progress.activity)
  }
}

/// Main's `DaysStudied`: the page's one readout.
private struct DaysStudied: View {
  let days: Int

  var body: some View {
    BigQuantity(
      String(
        localized: "\(days) days studied", table: "Progress", locale: .appLanguage,
        comment: "The readout over a calendar of study days"))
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
          String(localized: "\(lessons) lessons", table: "Progress", locale: .appLanguage),
          style: .pageTitle.monospacedDigit())
        BigQuantity(progressLearningTime(seconds), style: .pageTitle.monospacedDigit())
      }
    }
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
          "[activity-legend] Names the legend of a calendar of study days: a darker square means more minutes studied that day."
      ),
      legendLabel: Text(
        "Activity from less to more", tableName: "Progress",
        comment:
          "Legend of a heatmap, from the lightest to the darkest squares."),
      low: Text(
        "Less", tableName: "Progress",
        comment:
          "[activity-legend] The light end of a heatmap's legend: less activity."),
      high: Text(
        "More", tableName: "Progress",
        comment:
          "[activity-legend] The dark end of a heatmap's legend: more activity."),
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
      step: step(maximumSeconds: maximumSeconds),
      detail: ChartPointDetail(label: PlanDate.text(date.id, today: today), value: studyDetail),
      value: Double(timeSpentSeconds) / 60)
  }

  /// Its shade in `ActivityCalendar.shades`, darker for more minutes than the other days.
  func step(maximumSeconds: Int) -> Int {
    CalendarSteps.activity(
      studied: lessonCompletions > 0, seconds: timeSpentSeconds, maximumSeconds: maximumSeconds)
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
