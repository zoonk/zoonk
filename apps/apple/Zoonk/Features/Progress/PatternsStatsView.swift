import SwiftUI

extension ScorePatterns {
  /// An even week's word, where a best week names its day: Statistics' Best day value and the big
  /// word of Patterns' "Same every day".
  static var sameEveryDay: String {
    String(
      localized: "Same", table: "Progress",
      comment:
        "When the learner scores about the same on every weekday: the Statistics overview's Best day value, and the big word of the Patterns page's “Same every day”. Keep it to one short word."
    )
  }
}

struct PatternsStatsView: View {
  @Environment(ProgressStore.self) private var progress

  var body: some View {
    StatsContent(state: progress.patterns.state, retry: { await progress.patterns.refresh() }) {
      patterns in
      PatternsFinding(patterns: patterns)

      VStack(alignment: .leading, spacing: 12) {
        StatsColumns(minimumWidth: 760) {
          WeekPatterns(patterns: patterns)
            .frame(maxWidth: .infinity, alignment: .topLeading)
          TimeRings(
            patterns: patterns, showsLegend: patterns.timesHaveDash && !patterns.weekHasDash
          )
          .frame(maxWidth: .infinity, alignment: .topLeading)
        }

        if patterns.weekHasDash {
          PatternLegend()
        }
      }
    }
    .loads(progress.patterns)
  }
}

extension ScorePatterns {
  fileprivate var weekHasDash: Bool {
    weekdays.contains { $0.performance.totalAnswers < minimumAnswers }
  }

  fileprivate var timesHaveDash: Bool {
    dayparts.contains { $0.performance.totalAnswers < minimumAnswers }
  }
}

/// What a dash stands for: under both charts when a weekday has one, and under the times when only
/// they do, so it never sits beside a chart without a dash.
private struct PatternLegend: View {
  var body: some View {
    let notEnough = String(
      localized: "Not enough answers yet", table: "Progress",
      comment: "A time of day with too few answers to count")

    Text(verbatim: "– \(notEnough)")
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
  }
}

private struct PatternColumn: Identifiable {
  /// A group with too few answers to count draws no result: a dash for its value.
  enum State {
    case best
    case counted
    case empty
  }

  let id: String
  let name: String
  var shortName: String?
  var hours: String?
  let performance: ScorePerformance
  let state: State

  init(
    id: String, name: String, shortName: String? = nil, hours: String? = nil,
    performance: ScorePerformance, isBest: Bool, minimumAnswers: Int
  ) {
    self.id = id
    self.name = name
    self.shortName = shortName
    self.hours = hours
    self.performance = performance

    state =
      if performance.totalAnswers < minimumAnswers {
        .empty
      } else {
        isBest ? .best : .counted
      }
  }

  /// A group without answers says so instead of reading as 0%.
  func detail(minimumAnswers: Int) -> ChartPointDetail {
    let label = [name, hours].compactMap(\.self).joinedFacts()

    if performance.totalAnswers == 0 {
      return ChartPointDetail(
        label: label,
        value: String(
          localized: "No answers", table: "Progress",
          comment: "A day or part of the day without answers"))
    }

    return ChartPointDetail(
      label: label, value: wholePercent(performance.score),
      note: state == .empty
        ? String(
          localized: "\(performance.totalAnswers) answers, needs \(minimumAnswers) to count",
          table: "Progress",
          locale: .appLanguage,
          comment:
            "A chart tooltip's last line for a weekday or a time of day with fewer answers than it needs before its score counts as a pattern, such as “7 answers, needs 10 to count”"
        )
        : String(
          localized: "\(performance.totalAnswers) answers", table: "Progress",
          locale: .appLanguage, comment: "A count of answers"))
  }

  func spoken(_ detail: ChartPointDetail, bestLabel: String) -> String {
    [state == .best ? bestLabel : nil, detail.label, detail.value, detail.note]
      .compactMap(\.self).joined(separator: ", ")
  }
}

/// Columns on a 0–100% scale, rising from one baseline. Tapping a column shows its detail in a
/// tooltip beside it (`ChartInspection`).
private struct PatternChart: View {
  let title: Text
  var detail: Text?
  /// Spoken before the best column's name.
  let bestLabel: String
  let columns: [PatternColumn]
  let minimumAnswers: Int

  @Environment(ChartInspection.self) private var inspection
  @Namespace private var chart
  @State private var size = CGSize.zero

  private var inspected: Int? {
    inspection.index(in: chart).flatMap { columns.indices.contains($0) ? $0 : nil }
  }

  var body: some View {
    let details = columns.map { $0.detail(minimumAnswers: minimumAnswers) }

    StatsBlock(title: title, trailing: trailing) {
      HStack(alignment: .top, spacing: 0) {
        ForEach(Array(columns.enumerated()), id: \.element.id) { index, column in
          PatternColumnView(
            column: column, value: details[index].value, isInspected: inspected == index
          )
          .frame(maxWidth: .infinity)
          .contentShape(.rect)
          .onTapGesture {
            inspection.inspect(index, in: chart)
          }
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(column.spoken(details[index], bestLabel: bestLabel))
        }
      }
      .chartsPlotText()
      .onGeometryChange(for: CGSize.self) {
        $0.size
      } action: {
        size = $0
      }
      .onContinuousHover { phase in
        switch phase {
        case .active(let location):
          let index = Int(location.x / max(columnWidth, 1))
          inspection.inspect(min(max(index, 0), columns.count - 1), in: chart)
        case .ended:
          inspection.close(chart)
        }
      }
      .chartTooltip(inspected.map { details[$0] }, at: columnFrame(inspected ?? 0))
      .chartPointKeys(
        [.leftArrow, .rightArrow], in: chart,
        from: columns.firstIndex { $0.state == .best } ?? 0
      ) { index, key in
        min(max(index + (key == .leftArrow ? -1 : 1), 0), columns.count - 1)
      }
    }
  }

  private var columnWidth: Double {
    size.width / Double(max(columns.count, 1))
  }

  private var trailing: some View {
    detail?
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
  }

  private func columnFrame(_ index: Int) -> CGRect {
    CGRect(x: Double(index) * columnWidth, y: 0, width: columnWidth, height: size.height)
  }
}

private struct PatternColumnView: View {
  let column: PatternColumn
  /// Its share of right answers, or that it has no answers.
  let value: String
  let isInspected: Bool

  @Environment(\.horizontalSizeClass) private var sizeClass
  /// Room over a full bar for its value and the best column's crown.
  @ScaledMetric(relativeTo: .caption) private var headroom = 48.0
  @ScaledMetric(relativeTo: .caption) private var crownSize = 24.0

  private let barWidth = 32.0
  private let barCorner = 3.0

  private var fullBar: Double {
    sizeClass == .regular ? 144 : 112
  }

  var body: some View {
    VStack(spacing: 8) {
      VStack(spacing: 0) {
        plot
          .frame(height: fullBar + headroom, alignment: .bottom)

        Rectangle()
          .fill(.border)
          .frame(height: 1)
      }

      VStack(spacing: 2) {
        Text(column.shortName ?? column.name)
          .typeStyle(.meta.weight(column.state == .best ? .medium : .regular))
          .foregroundStyle(column.state == .best ? Color(.foreground) : Color.mutedForeground)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.7)
      .padding(.horizontal, 2)
    }
    .padding(.top, 4)
    .padding(.bottom, 8)
    .background(
      isInspected ? Color.muted : .clear, in: .rect(cornerRadius: Radius.lg, style: .continuous))
  }

  private var plot: some View {
    VStack(spacing: 4) {
      if column.state == .best {
        Image(systemName: "crown")
          .typeStyle(.small.weight(.medium))
          .foregroundStyle(Color(.background))
          .frame(width: crownSize, height: crownSize)
          .background(.success, in: .circle)
      }

      Text(column.state == .empty ? "–" : value)
        .typeStyle(.data.weight(column.state == .best ? .semibold : .regular))
        .foregroundStyle(column.state == .empty ? Color.mutedForeground : Color(.foreground))
        .lineLimit(1)
        .minimumScaleFactor(0.7)

      if column.state != .empty {
        UnevenRoundedRectangle(topLeadingRadius: barCorner, topTrailingRadius: barCorner)
          .fill(Color.success.opacity(column.state == .best ? 1 : 0.45))
          // Keeps a malformed stored share inside the plot while the number says what was stored.
          .frame(height: max(fullBar * min(max(column.performance.score, 0), 100) / 100, 2))
          .frame(maxWidth: barWidth)
      }
    }
  }
}

private struct WeekPatterns: View {
  let patterns: ScorePatterns

  private static let week: [ProgressWeekday] = [
    .monday, .tuesday, .wednesday, .thursday, .friday, .saturday, .sunday,
  ]

  var body: some View {
    PatternChart(
      title: Text(
        "By day", tableName: "Progress", comment: "Title of the patterns chart by weekday"),
      detail: Text(
        "% right · 90 days", tableName: "Progress",
        comment:
          "Says what a chart's bars measure and over how long: the share of answers right in the past 90 days."
      ),
      bestLabel: String(
        localized: "Best day", table: "Progress",
        comment: "The day of the week the learner answers best"),
      columns: Self.week.compactMap { weekday in
        patterns.weekdays.first { $0.weekday == weekday }
      }.map { day in
        PatternColumn(
          id: day.weekday.rawValue, name: day.weekday.localizedTitle(),
          shortName: day.weekday.localizedShortTitle(), performance: day.performance,
          isBest: day.weekday == patterns.dayVerdict.best?.weekday,
          minimumAnswers: patterns.minimumAnswers)
      },
      minimumAnswers: patterns.minimumAnswers)
  }
}

/// The best day as the page's one number; with no day ahead, what the answers say instead.
private struct PatternsFinding: View {
  let patterns: ScorePatterns

  @ScaledMetric(relativeTo: .largeTitle) private var crown = 32.0

  private static let gap = 12.0

  var body: some View {
    switch patterns.dayVerdict {
    case .best(let best):
      let day = best.weekday.localizedTitle()

      VStack(alignment: .leading, spacing: 0) {
        HStack(spacing: Self.gap) {
          Image(systemName: "crown")
            .resizable()
            .scaledToFit()
            .frame(width: crown, height: crown)
            .foregroundStyle(.success)
            .accessibilityHidden(true)

          LeadReadout(text: day, lead: day, style: .findingReadout)
        }

        Text(
          "Best day", tableName: "Progress", comment: "The day of the week the learner answers best"
        )
        .typeStyle(.rowTitle)
        .foregroundStyle(.mutedForeground)
        .padding(.leading, crown + Self.gap)
      }
      .accessibilityElement(children: .combine)
    case .even:
      let same = ScorePatterns.sameEveryDay

      LeadReadout(
        text: String(
          localized: "\(same) every day", table: "Progress",
          comment:
            "The patterns page's readout when the learner scores about the same on every weekday: “Same” big, then a small label."
        ), lead: same, style: .findingReadout)
    case .notEnough:
      Text("Answer more questions to see when you do best.", tableName: "Progress")
        .typeStyle(.lead.weight(.medium))
    }
  }
}

/// One ring per time of day, filled to its share right around the time's symbol: solid for the best
/// time and quieter for the others, as the bars are. A time without enough answers is a dashed
/// circle; its answers show on a tap.
private struct TimeRings: View {
  let patterns: ScorePatterns
  let showsLegend: Bool

  @Environment(ChartInspection.self) private var inspection
  @Namespace private var chart
  @ScaledMetric(relativeTo: .body) private var ring = 56.0
  @State private var size = CGSize.zero
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  private var perRow: Int { dynamicTypeSize.isAccessibilitySize ? 2 : 4 }

  private var rows: Int { (columns.count + perRow - 1) / perRow }

  /// The API counts parts of the day from midnight; a learner's day runs from the morning to the
  /// night after it.
  private let order: [ProgressDaypart] = [.morning, .afternoon, .evening, .night]

  private var times: [DaypartScorePattern] {
    order.compactMap { daypart in patterns.dayparts.first { $0.daypart == daypart } }
  }

  private var columns: [PatternColumn] {
    times.map { time in
      PatternColumn(
        id: time.daypart.rawValue, name: String(localized: time.daypart.localizedTitle),
        hours: time.daypart.localizedTimeRange(), performance: time.performance,
        isBest: time.daypart == patterns.timeVerdict.best?.daypart,
        minimumAnswers: patterns.minimumAnswers)
    }
  }

  var body: some View {
    let columns = columns
    let details = columns.map { $0.detail(minimumAnswers: patterns.minimumAnswers) }
    let inspected = inspection.index(in: chart).flatMap { columns.indices.contains($0) ? $0 : nil }
    let bestLabel = String(
      localized: "Best time", table: "Progress",
      comment: "The time of day the learner answers best in")

    StatsBlock(
      title: Text(
        "By time of day", tableName: "Progress",
        comment: "Title of the patterns rings by time of day")
    ) {
      VStack(alignment: .leading, spacing: 12) {
        LazyVGrid(
          columns: Array(
            repeating: GridItem(.flexible(), spacing: 0, alignment: .top), count: perRow),
          spacing: 8
        ) {
          ForEach(Array(columns.enumerated()), id: \.element.id) { index, column in
            TimeRingColumn(
              column: column, symbolName: times[index].daypart.symbolName,
              value: details[index].value, ring: ring
            )
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity)
            .background(
              inspected == index ? Color.muted : .clear,
              in: .rect(cornerRadius: Radius.lg, style: .continuous)
            )
            .contentShape(.rect)
            .onTapGesture { inspection.inspect(index, in: chart) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(column.spoken(details[index], bestLabel: bestLabel))
          }
        }
        .onGeometryChange(for: CGSize.self) {
          $0.size
        } action: {
          size = $0
        }
        .chartTooltip(inspected.map { details[$0] }, at: cell(inspected ?? 0))
        .chartPointKeys(
          [.leftArrow, .rightArrow], in: chart,
          from: columns.firstIndex { $0.state == .best } ?? 0
        ) { index, key in
          min(max(index + (key == .leftArrow ? -1 : 1), 0), columns.count - 1)
        }

        if showsLegend {
          PatternLegend()
        }
      }
    }
  }

  private func cell(_ index: Int) -> CGRect {
    let width = size.width / Double(perRow)
    let height = size.height / Double(max(rows, 1))
    return CGRect(
      x: Double(index % perRow) * width, y: Double(index / perRow) * height, width: width,
      height: height)
  }
}

private struct TimeRingColumn: View {
  let column: PatternColumn
  let symbolName: String
  let value: String
  let ring: Double

  var body: some View {
    VStack(spacing: 4) {
      mark
        .frame(width: ring, height: ring)
        .padding(.bottom, 8)

      if column.state == .empty {
        Text(verbatim: "–")
          .typeStyle(.readout)
          .foregroundStyle(.mutedForeground)
      } else {
        BigQuantity(value, style: .readout)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }

      VStack(spacing: 0) {
        Text(column.name)
          .typeStyle(.meta.weight(column.state == .best ? .medium : .regular))
          .foregroundStyle(column.state == .best ? Color(.foreground) : .mutedForeground)
          .lineLimit(1)
          .minimumScaleFactor(0.7)

        if let hours = column.hours {
          Text(hours)
            .typeStyle(.data)
            .foregroundStyle(.faint)
            .multilineTextAlignment(.center)
            .lineLimit(2)
        }
      }
    }
  }

  private var symbol: some View {
    Image(systemName: symbolName)
      .typeStyle(.lead)
      .foregroundStyle(column.state == .best ? Color(.foreground) : .mutedForeground)
  }

  @ViewBuilder
  private var mark: some View {
    if column.state == .empty {
      Circle()
        .strokeBorder(.faint, style: StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
        .overlay { symbol }
    } else {
      GoalRing(
        share: column.performance.score / 100, size: ring, isQuiet: column.state != .best
      ) {
        symbol
      }
    }
  }
}
