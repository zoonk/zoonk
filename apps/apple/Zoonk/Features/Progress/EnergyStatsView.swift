import SwiftUI

struct EnergyStatsView: View {
  @Environment(ProgressStore.self) private var progress

  var body: some View {
    StatsContent(state: progress.energy.state, retry: { await progress.energy.refresh() }) {
      energy in
      EnergyToday(currentEnergy: energy.currentEnergy)
      EnergyCalendar(days: energy.days)
      if energy.fullDays > 0 { EnergyFullDays(days: energy.fullDays) }
      EnergyHowItWorks(changes: energy.changes)
    }
    .loads(progress.energy)
  }
}

private struct EnergyToday: View {
  let currentEnergy: Double

  @ScaledMetric(relativeTo: .largeTitle) private var batteryWidth = 96.0
  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    let layout =
      isStacked
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
      : AnyLayout(HStackLayout(spacing: 20))

    layout {
      EnergyBattery(share: currentEnergy / 100, size: .object)
        .frame(width: batteryWidth)

      VStack(alignment: .leading, spacing: 2) {
        BigQuantity(wholePercent(currentEnergy))

        Text(
          "How strong your study habit is", tableName: "Progress",
          comment:
            "Under the big number on the Energy page, such as “72%”: what the number measures. A label, never a question: it grows as the learner studies often and shrinks slowly when they stop."
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      }
    }
    .accessibilityElement(children: .combine)
  }
}

private struct EnergyCalendar: View {
  let days: [EnergyProgressDay]

  /// A shade for every tenth, so a few weeks of study show as a slope, then the solid one for a full
  /// day alone. They start at Activity's lightest: any paler and a learner's first week fades into
  /// the page.
  private static let shades =
    [Color.surface3] + (0..<10).map { Color.energy.opacity(0.25 + 0.06 * Double($0)) }
    + [Color.energy]

  private static let legendShades = [0.0, 25, 50, 75, 100].map { shades[CalendarSteps.energy($0)] }

  var body: some View {
    let today = PlanDate.today()
    let none = wholePercent(0)
    let full = wholePercent(100)

    StatsCalendar(
      gridLabel: Text("Energy by day", tableName: "Progress"),
      legendTitle: Text(StatsSection.energy.title),
      legendLabel: Text(verbatim: "\(none) – \(full)"),
      low: Text(verbatim: none),
      high: Text(verbatim: full),
      shades: Self.shades,
      legendShades: Self.legendShades,
      days: days.map { $0.calendarDay(today: today) },
      chartTitle: String(localized: "Energy by day", table: "Progress"),
      maximum: 100,
      valueText: wholePercent,
      chartSummary: { visibleDays, _ in visibleDays.last?.detail.spoken ?? "" })
  }
}

extension EnergyProgressDay {
  fileprivate func calendarDay(today: String) -> CalendarDay {
    CalendarDay(
      date: date,
      step: CalendarSteps.energy(energy),
      detail: ChartPointDetail(label: PlanDate.text(date.id, today: today), value: words),
      value: energy)
  }

  private var words: String {
    guard let energy else {
      return String(
        localized: "No Energy recorded", table: "Progress",
        comment:
          "A calendar day's value, shown in a small tooltip under the day's date, for a day without an Energy value."
      )
    }

    return String(
      localized: "\(wholePercent(energy)) Energy", table: "Progress",
      comment:
        "A calendar day's value, shown in a small tooltip under the day's date: the buddy's Energy that day, such as “72% Energy”."
    )
  }
}

/// Where Activity has its totals. Nothing until the first full day, so 0 never reads as a failure.
private struct EnergyFullDays: View {
  let days: Int

  @ScaledMetric(relativeTo: .title) private var batteryWidth = 40.0

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      Divider()

      HStack(alignment: .firstTextBaseline, spacing: 12) {
        EnergyBattery(share: 1).frame(width: batteryWidth)

        BigQuantity(
          String(
            localized: "\(days) days at full Energy", table: "Progress", locale: .appLanguage,
            comment:
              "A total under the Energy page's calendar, after a small full battery, with its number drawn large: on how many days ever the learner's Energy was at 100%, such as “3 days at full Energy”. Energy is this page's title, the battery, never Brain Power. Start with the number, and write no percent or other number."
          ),
          style: .pageTitle.monospacedDigit())
      }
    }
  }
}

private struct EnergyHowItWorks: View {
  let changes: EnergyChanges

  @ScaledMetric(relativeTo: .body) private var ringSize = 16.0

  var body: some View {
    VStack(alignment: .leading, spacing: sectionTitleGap) {
      SectionTitle(
        Text(
          "How it works", tableName: "Progress",
          comment: "Title over what raises and lowers Energy, on the Energy page")
      ) {
        EmptyView()
      }

      DividedRows {
        StatRow(
          title: Text(
            "Right answer", tableName: "Progress",
            comment: "What one right answer adds to Energy, beside its percent"),
          value: signedPercent(changes.correctAnswer)
        ) {
          Image(systemName: "checkmark").foregroundStyle(.success)
        }

        StatRow(
          title: Text(
            "Wrong answer", tableName: "Progress",
            comment: "What one wrong answer takes from Energy, beside its percent"),
          value: signedPercent(changes.incorrectAnswer)
        ) {
          Image(systemName: "xmark").foregroundStyle(.destructive)
        }

        StatRow(
          title: Text(
            "Day without study", tableName: "Progress",
            comment:
              "What a day on which the learner studied nothing takes from Energy, beside its percent. Neutral: never “missed” or “skipped”."
          ),
          value: signedPercent(changes.dayWithoutStudy)
        ) {
          StudiedDayRing(studied: false, size: ringSize)
        }
      }
    }
  }
}
