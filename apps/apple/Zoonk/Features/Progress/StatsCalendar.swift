import Accessibility
import SwiftUI

struct CalendarDay: Equatable, Sendable {
  let date: ProgressDate
  let step: Int
  let detail: ChartPointDetail
  let value: Double?
}

enum CalendarSteps {
  /// Relative steps of time studied, so a learner tells shorter days from longer ones even while
  /// their minutes are few. A study day with no recorded time (older imported days) takes the
  /// lightest step.
  static func activity(studied: Bool, seconds: Int, maximumSeconds: Int) -> Int {
    guard studied else {
      return 0
    }

    guard maximumSeconds > 0 else {
      return 1
    }

    return max(1, Int((Double(seconds) / Double(maximumSeconds) * 4).rounded(.up)))
  }

  static func energy(_ energy: Double?) -> Int {
    guard let energy, energy > 0 else {
      return 0
    }

    return energy >= 100 ? 5 : Int((energy / 25).rounded(.up))
  }

  static func defaultIndex(_ days: [CalendarDay]) -> Int {
    days.lastIndex { $0.step > 0 } ?? max(days.count - 1, 0)
  }

  /// The grid is column-major: up and down move a day within its week, left and right a week.
  static func index(from index: Int, key: KeyEquivalent, count: Int) -> Int {
    let weekday = index % 7

    switch key {
    case .upArrow:
      return weekday == 0 ? index : index - 1
    case .downArrow:
      return weekday == 6 || index + 1 >= count ? index : index + 1
    case .leftArrow:
      return index < 7 ? index : index - 7
    case .rightArrow:
      return index + 7 >= count ? index : index + 7
    default:
      return index
    }
  }
}

struct StatsCalendarWindow: Equatable {
  let weeks: Int
  let months: Int

  init(width: Double, compact: Bool, availableWeeks: Int) {
    let short = compact || width < 52 * 12 - 2
    weeks = min(availableWeeks, short ? 26 : 52)
    months = short ? 6 : 12
  }
}

/// The grid is one control, so the squares stay small without hundreds of tiny targets. Tapping a
/// day shows its detail in a tooltip beside it (`ChartInspection`). Weeks start on Sunday, so
/// Monday, Wednesday and Friday are named beside their rows, as main's calendar does, except at the
/// accessibility text sizes, where a name is taller than the rows it would sit beside.
struct StatsCalendar: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.dynamicTypeSize) private var typeSize
  let gridLabel: Text
  let legendTitle: Text
  let legendLabel: Text
  let low: Text
  let high: Text
  let shades: [Color]
  let days: [CalendarDay]
  let chartTitle: String
  /// How the Audio Graph speaks a day's value.
  let valueText: (Double) -> String
  let chartSummary: ([CalendarDay], Int) -> String

  @Environment(ChartInspection.self) private var inspection
  @Namespace private var chart
  @State private var width = 0.0
  @ScaledMetric(relativeTo: .caption2) private var headerHeight = 16.0
  @ScaledMetric(relativeTo: .caption2) private var swatchSize = 10.0
  @ScaledMetric(relativeTo: .caption2) private var weekdaysWidth = 28.0

  private let gap = 2.0
  private let weekdaysGap = 8.0

  private var gridSpace: Double { max(width - gridStart, 0) }

  private var window: StatsCalendarWindow {
    StatsCalendarWindow(
      width: gridSpace, compact: sizeClass == .compact, availableWeeks: (days.count + 6) / 7)
  }

  /// Monday, Wednesday and Friday, in the app's language, beside the second, fourth and sixth rows.
  private var weekdayNames: [(row: Int, name: String)] {
    guard !typeSize.isAccessibilitySize else { return [] }
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = .appLanguage
    let names = calendar.shortWeekdaySymbols
    return [1, 3, 5].map { ($0, names[$0]) }
  }

  private var visibleDays: [CalendarDay] {
    guard let last = days.last?.date.date(in: .gmt) else { return [] }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    let weekday = calendar.component(.weekday, from: last) - 1
    return Array(days.suffix(max(window.weeks - 1, 0) * 7 + weekday + 1))
  }

  private var title: Text {
    window.months == 6
      ? Text("Past 6 months", tableName: "Progress")
      : Text("Past 12 months", tableName: "Progress")
  }

  private var inspected: Int? {
    inspection.index(in: chart).flatMap { visibleDays.indices.contains($0) ? $0 : nil }
  }

  private var activeIndex: Int {
    inspected ?? CalendarSteps.defaultIndex(visibleDays)
  }

  private var weeks: Int { (visibleDays.count + 6) / 7 }

  private var cell: Double {
    min(max(((gridSpace + gap) / Double(max(weeks, 1)) - gap).rounded(.down), 1), 16)
  }

  private var step: Double {
    weeks > 1 ? max(cell + gap, (gridSpace - cell) / Double(weeks - 1)) : cell + gap
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline) {
          title.typeStyle(.body.weight(.semibold))
          Spacer(minLength: 16)
          legend
        }

        VStack(alignment: .leading, spacing: 4) {
          title.typeStyle(.body.weight(.semibold))
          legend
        }
      }

      grid
        .background {
          CalendarTooltip(
            detail: inspected.map { visibleDays[$0].detail }, square: square(inspected ?? 0))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: Double.self) {
      $0.size.width
    } action: {
      width = $0
    }
  }

  /// The key's title beside its scale, or over it when both don't fit one line.
  private var legend: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 8) {
        legendTitle
          .foregroundStyle(.foreground)
          .fixedSize()
        scale
      }

      VStack(alignment: .leading, spacing: 4) {
        legendTitle
          .foregroundStyle(.foreground)
          .fixedSize(horizontal: false, vertical: true)
        scale
      }
    }
    .typeStyle(.small)
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(legendLabel)
  }

  private var scale: some View {
    HStack(spacing: 4) {
      low.fixedSize()

      ForEach(shades.indices, id: \.self) { index in
        RoundedRectangle(cornerRadius: 2, style: .continuous)
          .fill(shades[0])
          .overlay {
            if index > 0 {
              RoundedRectangle(cornerRadius: 2, style: .continuous).fill(shades[index])
            }
          }
          .aspectRatio(1, contentMode: .fit)
          .frame(maxWidth: swatchSize)
      }

      high.fixedSize()
    }
  }

  private var grid: some View {
    Canvas { context, size in
      for (index, day) in visibleDays.enumerated() {
        let path = Path(roundedRect: square(index), cornerRadius: 2)
        context.fill(path, with: .color(shades[0]))

        if day.step > 0, shades.indices.contains(day.step) {
          context.fill(path, with: .color(shades[day.step]))
        }
      }

      if let inspected {
        let square = square(inspected)
        context.stroke(
          Path(roundedRect: square.insetBy(dx: 1, dy: 1), cornerRadius: 2),
          with: .color(Color(.foreground)), lineWidth: 2)
        context.stroke(
          Path(roundedRect: square.insetBy(dx: 2.5, dy: 2.5), cornerRadius: 1),
          with: .color(Color(.systemBackground)), lineWidth: 1)
      }

      for (row, name) in weekdayNames {
        context.draw(
          context.resolve(label(name, in: context.environment)),
          at: CGPoint(x: 0, y: headerHeight + Double(row) * (cell + gap) + cell / 2),
          anchor: .leading)
      }

      var labelsEnd = -Double.infinity

      for (week, text, isLast) in monthLabels {
        let month = context.resolve(label(text, in: context.environment))
        let width = month.measure(in: size).width
        let x = gridStart + Double(week) * step + (isLast ? cell : 0)
        let start = isLast ? x - width : x

        guard start >= labelsEnd + 4 else { continue }

        context.draw(month, at: CGPoint(x: x, y: 0), anchor: isLast ? .topTrailing : .topLeading)
        labelsEnd = start + width
      }
    }
    .frame(idealWidth: gridWidth(step: step), maxWidth: gridWidth(step: step))
    .frame(height: headerHeight + 7 * cell + 6 * gap)
    .contentShape(.rect)
    .gesture(SpatialTapGesture().onEnded { inspect(at: $0.location) })
    .onContinuousHover { phase in
      switch phase {
      case .active(let location):
        inspect(at: location)
      case .ended:
        inspection.close(chart)
      }
    }
    .chartPointKeys(
      [.upArrow, .downArrow, .leftArrow, .rightArrow], in: chart, from: activeIndex
    ) { index, key in
      CalendarSteps.index(from: index, key: key, count: visibleDays.count)
    }
    .accessibilityElement()
    .accessibilityLabel(gridLabel)
    .accessibilityValue(
      visibleDays.indices.contains(activeIndex) ? visibleDays[activeIndex].detail.spoken : ""
    )
    .accessibilityAdjustableAction { direction in
      switch direction {
      case .increment:
        inspection.inspect(min(activeIndex + 1, visibleDays.count - 1), in: chart)
      case .decrement:
        inspection.inspect(max(activeIndex - 1, 0), in: chart)
      @unknown default:
        break
      }
    }
    .accessibilityAction(
      named: Text(
        "Next week", tableName: "Progress",
        comment: "VoiceOver action moving a calendar's picked day a week later")
    ) {
      inspection.inspect(min(activeIndex + 7, visibleDays.count - 1), in: chart)
    }
    .accessibilityAction(
      named: Text(
        "Previous week", tableName: "Progress",
        comment: "VoiceOver action moving a calendar's picked day a week earlier")
    ) {
      inspection.inspect(max(activeIndex - 7, 0), in: chart)
    }
    .accessibilityChartDescriptor(
      CalendarChartDescriptor(
        title: chartTitle, summary: chartSummary(visibleDays, window.months), days: visibleDays,
        valueText: valueText))
  }

  private var gridStart: Double { typeSize.isAccessibilitySize ? 0 : weekdaysWidth + weekdaysGap }

  private func label(_ text: String, in environment: EnvironmentValues) -> Text {
    Text(text).font(TypeStyle.small.monospaced().font(in: environment))
      .foregroundStyle(Color.faint)
  }

  private func gridWidth(step: Double) -> Double {
    gridStart + Double(max(weeks - 1, 0)) * step + cell
  }

  private func square(_ index: Int) -> CGRect {
    CGRect(
      x: gridStart + Double(index / 7) * step,
      y: headerHeight + Double(index % 7) * (cell + gap),
      width: cell, height: cell)
  }

  /// Not over the first two weeks, where a partial month would crowd the next.
  private var monthLabels: [(week: Int, text: String, isLast: Bool)] {
    var utc = Calendar(identifier: .gregorian)
    utc.timeZone = .gmt

    return visibleDays.indices.compactMap { index in
      let day = visibleDays[index]
      let week = index / 7

      guard day.date.day == 1, week >= 2, let date = day.date.date(in: .gmt) else {
        return nil
      }

      return (
        week, PlanDate.format(PlanDate.isoDate(date), .rowMonth, today: "", year: .never),
        week == weeks - 1
      )
    }
  }

  /// A tap or a pointer off every day closes the tooltip.
  private func inspect(at location: CGPoint) {
    let week = Int(((location.x - gridStart + (step - cell) / 2) / step).rounded(.down))
    let weekday = Int(((location.y - headerHeight) / (cell + gap)).rounded(.down))
    let index = week * 7 + weekday

    if (0..<7).contains(weekday), week >= 0, visibleDays.indices.contains(index) {
      inspection.inspect(index, in: chart)
    } else {
      inspection.close(chart)
    }
  }

}

private struct CalendarTooltip: View {
  let detail: ChartPointDetail?
  let square: CGRect

  var body: some View {
    Color.clear.chartTooltip(detail, at: square)
  }
}

private struct CalendarChartDescriptor: AXChartDescriptorRepresentable {
  let title: String
  let summary: String
  let days: [CalendarDay]
  let valueText: (Double) -> String

  func makeChartDescriptor() -> AXChartDescriptor {
    let values = days.compactMap(\.value)
    let labels = days.map(\.detail.spoken)

    let xAxis = AXNumericDataAxisDescriptor(
      title: String(
        localized: "Day", table: "Progress", comment: "Audio graph axis: the calendar's days"),
      range: 0...Double(max(days.count - 1, 1)),
      gridlinePositions: []
    ) { index in
      labels.indices.contains(Int(index)) ? labels[Int(index)] : ""
    }

    let yAxis = AXNumericDataAxisDescriptor(
      title: title,
      range: 0...max(values.max() ?? 1, 1),
      gridlinePositions: []
    ) { value in
      valueText(value)
    }

    let points = days.enumerated().compactMap { index, day in
      day.value.map { AXDataPoint(x: Double(index), y: $0) }
    }

    return AXChartDescriptor(
      title: title, summary: summary, xAxis: xAxis, yAxis: yAxis, additionalAxes: [],
      series: [AXDataSeriesDescriptor(name: title, isContinuous: false, dataPoints: points)])
  }
}
