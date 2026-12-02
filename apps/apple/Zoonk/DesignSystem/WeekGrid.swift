import SwiftUI

/// Main's `WeekGrid`: days as a grid of weeks, a row a week and a column a weekday, the week's
/// first date at the row's start, the weekdays' letters over their columns and the last day
/// outlined. `days` start on a Sunday. `.page` is the grid a page leads with. The grid is one
/// control: a tap shows a day's detail beside it, and VoiceOver steps through the days.
struct WeekGrid: View {
  enum Size {
    case row
    case page
  }

  let days: [CalendarDay]
  /// From the empty day to the fullest.
  let shades: [Color]
  let label: Text
  var size = Size.row

  @Environment(ChartInspection.self) private var inspection
  @Namespace private var chart
  @State private var width = 0.0
  @ScaledMetric(relativeTo: .caption2) private var labelWidth = 44.0
  @ScaledMetric(relativeTo: .caption2) private var headHeight = 14.0

  private var gap: Double { size == .page ? 6 : 4 }

  private var weeks: Int { (days.count + 6) / 7 }

  private var cell: Double {
    let fits = (width - labelWidth - gap * 7) / 7
    return max(min(fits, size == .page ? 48 : 30), 8)
  }

  private var rowHeight: Double { size == .page ? min(cell, 40) : min(cell, 24) }

  private var inspected: Int? {
    inspection.index(in: chart).flatMap { days.indices.contains($0) ? $0 : nil }
  }

  private var activeIndex: Int {
    inspected ?? CalendarSteps.defaultIndex(days)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: gap) {
        Color.clear.frame(width: labelWidth, height: 1)

        ForEach(0..<7, id: \.self) { weekday in
          Text(Self.weekdayLetter(weekday))
            .typeStyle(.small.monospaced())
            .foregroundStyle(.faint)
            .frame(width: cell)
        }
      }
      .frame(height: headHeight)
      .accessibilityHidden(true)

      grid
        .background {
          Color.clear.chartTooltip(
            inspected.map { days[$0].detail }, at: square(inspected ?? 0))
        }
    }
    .frame(maxWidth: 448, alignment: .leading)
    .onGeometryChange(for: Double.self) {
      $0.size.width
    } action: {
      width = $0
    }
  }

  private var grid: some View {
    Canvas { context, _ in
      for (index, day) in days.enumerated() {
        let rect = square(index)
        let path = Path(roundedRect: rect, cornerRadius: 6)
        context.fill(path, with: .color(shades[0]))

        if day.step > 0, shades.indices.contains(day.step) {
          context.fill(path, with: .color(shades[day.step]))
        }

        if index == days.count - 1 {
          context.stroke(
            Path(roundedRect: rect.insetBy(dx: -2, dy: -2), cornerRadius: 7),
            with: .color(Color(.foreground)), lineWidth: 2)
        }
      }

      if let inspected {
        context.stroke(
          Path(roundedRect: square(inspected).insetBy(dx: 1, dy: 1), cornerRadius: 5),
          with: .color(Color(.foreground).opacity(0.5)), lineWidth: 2)
      }

      for week in 0..<weeks where days.indices.contains(week * 7) {
        let text = context.resolve(
          Text(PlanDate.format(days[week * 7].date.id, .row, today: "", year: .never))
            .font(TypeStyle.small.monospaced().font(in: context.environment))
            .foregroundStyle(Color.faint))
        context.draw(
          text, at: CGPoint(x: 0, y: Double(week) * (rowHeight + gap) + rowHeight / 2),
          anchor: .leading)
      }
    }
    .frame(height: Double(weeks) * rowHeight + Double(max(weeks - 1, 0)) * gap)
    .contentShape(.rect)
    .gesture(SpatialTapGesture().onEnded { inspect(at: $0.location) })
    .chartPointKeys(
      [.upArrow, .downArrow, .leftArrow, .rightArrow], in: chart, from: activeIndex
    ) { index, key in
      switch key {
      case .leftArrow: max(index - 1, 0)
      case .rightArrow: min(index + 1, days.count - 1)
      case .upArrow: index >= 7 ? index - 7 : index
      case .downArrow: index + 7 < days.count ? index + 7 : index
      default: index
      }
    }
    .accessibilityElement()
    .accessibilityLabel(label)
    .accessibilityValue(days.indices.contains(activeIndex) ? days[activeIndex].detail.spoken : "")
    .accessibilityAdjustableAction { direction in
      switch direction {
      case .increment: inspection.inspect(min(activeIndex + 1, days.count - 1), in: chart)
      case .decrement: inspection.inspect(max(activeIndex - 1, 0), in: chart)
      @unknown default: break
      }
    }
  }

  private func square(_ index: Int) -> CGRect {
    CGRect(
      x: labelWidth + gap + Double(index % 7) * (cell + gap),
      y: Double(index / 7) * (rowHeight + gap), width: cell, height: rowHeight)
  }

  private func inspect(at location: CGPoint) {
    let column = Int(((location.x - labelWidth - gap) / (cell + gap)).rounded(.down))
    let row = Int((location.y / (rowHeight + gap)).rounded(.down))
    let index = row * 7 + column

    if (0..<7).contains(column), row >= 0, days.indices.contains(index) {
      inspection.inspect(index, in: chart)
    } else {
      inspection.close(chart)
    }
  }

  /// Sunday counted 0.
  private static func weekdayLetter(_ weekday: Int) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = .appLanguage
    return calendar.veryShortStandaloneWeekdaySymbols[weekday % 7].uppercased()
  }
}
