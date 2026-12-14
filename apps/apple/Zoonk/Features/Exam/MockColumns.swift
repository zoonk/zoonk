import SwiftUI

var mockRightAnswers: Text {
  Text("Right answers", tableName: "Exam", comment: "[accuracy-rate] What a mock's column measures")
}

/// Main's `MockColumnsChart`: the exam's mocks in the order they come, each taken one a column
/// filled to its share and opening its result, the running one with a play mark, and the exam's
/// flag at the chart's end edge.
struct MockColumns: View {
  /// Past this many columns their labels would touch, so only the newest keeps its words.
  private static let labeledColumns = 4

  let exam: ExamView
  /// Where a column leads; from a sheet, it closes the sheet first.
  let open: (AppRoute) -> Void

  @ScaledMetric(relativeTo: .body) private var barHeight = 96.0
  @ScaledMetric(relativeTo: .caption) private var labelHeight = 20.0

  static func has(_ exam: ExamView) -> Bool {
    !exam.mocks.isEmpty || !exam.runningMocks.isEmpty
  }

  var body: some View {
    let taken = exam.mocks.sorted { $0.finishedAt < $1.finishedAt }
    let labeled = taken.count + exam.runningMocks.count <= Self.labeledColumns

    VStack(alignment: .leading, spacing: 4) {
      if !taken.isEmpty {
        (taken.allSatisfy { $0.scoring == .net }
          ? Text("Score", tableName: "Exam", comment: "What a mock's column measures")
          : mockRightAnswers)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      HStack(alignment: .top, spacing: 10) {
        ForEach(taken) { mock in
          TakenColumn(
            mock: mock, labeled: labeled || mock.id == taken.last?.id,
            dated: labeled || exam.runningMocks.isEmpty, crowded: !labeled, metrics: metrics,
            open: open)
        }

        ForEach(exam.runningMocks) { running in
          RunningColumn(running: running, crowded: !labeled, metrics: metrics, open: open)
        }

        if let first = exam.days.first {
          Spacer(minLength: 0)
          flag(first)
        }
      }
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
  }

  private var metrics: ColumnMetrics {
    ColumnMetrics(bar: barHeight, label: labelHeight)
  }

  private func flag(_ day: ExamView.Day) -> some View {
    let today = PlanDate.today()
    let dayText = PlanDate.text(day.date, today: today)
    let axis = PlanDate.date(day.date).map { AxisDate($0, timeZone: .gmt) }
    let shown = axis.map {
      exam.daysEstimated
        ? AxisDate(
          day: String(
            localized: "~\($0.day)", table: "Plan",
            comment: "An estimated day or month, like '~Nov 20'"),
          year: $0.year)
        : $0
    }
    let date =
      exam.namedMonth
      ? PlanDate.monthText(day.date, today: today)
      : exam.daysEstimated
        ? String(
          localized: "About \(dayText)", table: "Plan",
          comment:
            "[date-estimate] An estimated day, read aloud; the argument is a day like 'Nov 20'")
        : dayText

    return VStack(spacing: 6) {
      Color.clear.frame(height: labelHeight)
      Image(systemName: "flag")
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
        .padding(.bottom, 20)
        .frame(height: barHeight, alignment: .bottom)
      ColumnLabel(
        text: exam.namedMonth ? nil : shown?.day, year: exam.namedMonth ? nil : shown?.year,
        height: labelHeight)
    }
    .fixedSize(horizontal: true, vertical: false)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: date))
  }
}

/// Main's axis date: the day in figures ("3/28", "28/03"), so it fits under its column in any
/// language, and its year on a line of its own once it isn't this year's.
private struct AxisDate {
  let day: String
  let year: String?

  init(day: String, year: String?) {
    self.day = day
    self.year = year
  }

  init(_ date: Date, timeZone: TimeZone = .current) {
    (day, year) = PlanDate.axis(date, timeZone: timeZone)
  }
}

private struct ColumnMetrics {
  let bar: Double
  let label: Double
}

private struct ColumnLabel: View {
  var text: String?
  /// A date's year, on a line of its own under the day.
  var year: String?
  var isStrong = false
  var isSans = false
  let height: Double

  var body: some View {
    VStack(spacing: 0) {
      line(text ?? "")
      if let year { line(year) }
    }
    .frame(minHeight: height, alignment: .top)
  }

  private func line(_ text: String) -> some View {
    Text(verbatim: text)
      .typeStyle(isSans ? .meta : .data)
      .fontWeight(isStrong ? .medium : nil)
      .foregroundStyle(isStrong ? Color(.foreground) : .mutedForeground)
      .lineLimit(1)
      .fixedSize()
  }
}

/// A column's body: the column itself narrows as more come, and its labels may run past it. In a
/// crowded row (main's) the one labeled column's words end on its edge and run back over the
/// unlabeled columns, never into the next column's words.
private struct ColumnBody<Bar: View>: View {
  let top: ColumnLabel
  let bottom: ColumnLabel
  var crowded = false
  let metrics: ColumnMetrics
  @ViewBuilder let bar: Bar

  var body: some View {
    VStack(spacing: 6) {
      placed(top)
      bar
        .frame(maxWidth: .infinity)
        .frame(height: metrics.bar)
        .clipShape(.rect(cornerRadius: 8))
      placed(bottom)
    }
    .frame(minWidth: 12, maxWidth: 48)
    .contentShape(.rect)
  }
}

extension ColumnBody {
  @ViewBuilder fileprivate func placed(_ label: ColumnLabel) -> some View {
    if crowded {
      // Out of layout, so wider words never widen the column: they end on its trailing edge.
      label.hidden().frame(width: 0).frame(maxWidth: .infinity)
        .overlay(alignment: .topTrailing) { label }
    } else {
      label.frame(width: 0)
    }
  }
}

private struct TakenColumn: View {
  let mock: ExamMockSummary
  let labeled: Bool
  /// A running mock after it takes the axis in a crowded row; the date stays in its spoken name.
  let dated: Bool
  let crowded: Bool
  let metrics: ColumnMetrics
  let open: (AppRoute) -> Void

  var body: some View {
    let share = share
    let percent = share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
    let axis = labeled && dated ? AxisDate(mock.finishedAt) : nil
    let date =
      axis.map { [$0.day, $0.year].compactMap(\.self).joined(separator: " ") }
      ?? PlanDate.moment(mock.finishedAt)
    let subject = mock.shape?.kind == .area ? mock.shape?.area : nil

    let column = ColumnBody(
      top: ColumnLabel(
        text: labeled ? percent : nil, isStrong: true, isSans: true, height: metrics.label),
      bottom: ColumnLabel(
        text: axis?.day, year: axis?.year,
        height: metrics.label),
      crowded: crowded,
      metrics: metrics
    ) {
      ZStack(alignment: .bottom) {
        Color.muted
        RoundedRectangle(cornerRadius: 8)
          .fill(Color.success)
          .frame(height: metrics.bar * max(share, 0.04))
      }
    }

    let label = Text(
      verbatim: [MockLabels.title(number: mock.number), subject, percent, date]
        .compactMap(\.self).joined(separator: ", "))

    if let blockId = mock.blockId {
      Button {
        open(.mock(blockId: blockId))
      } label: {
        column
      }
      .buttonStyle(.plain)
      .accessibilityLabel(label)
    } else {
      column
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
  }

  /// Right answers, or the net score where wrong answers cost.
  private var share: Double {
    guard mock.total > 0 else { return 0 }
    let value = mock.scoring == .net ? mock.measure : mock.correct
    return min(1, max(0, value / Double(mock.total)))
  }
}

private struct RunningColumn: View {
  let running: ExamView.RunningMock
  let crowded: Bool
  let metrics: ColumnMetrics
  let open: (AppRoute) -> Void

  var body: some View {
    let resume = String(localized: "Continue", table: "Exam", comment: "A running mock")
    let progress = String(
      localized: "\(running.answered) of \(running.questions) answered", table: "Practice",
      locale: .appLanguage)
    let label = [resume, MockLabels.title(number: running.number), progress].joined(separator: ", ")

    Button {
      open(.mock(blockId: running.id))
    } label: {
      ColumnBody(
        top: ColumnLabel(height: metrics.label),
        bottom: ColumnLabel(
          text: resume,
          isStrong: true, isSans: true, height: metrics.label),
        crowded: crowded,
        metrics: metrics
      ) {
        Image(systemName: "play.fill")
          .typeStyle(.meta)
          .foregroundStyle(Color(.foreground))
          .padding(.bottom, 10)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
          .overlay {
            RoundedRectangle(cornerRadius: 8).strokeBorder(Color(.foreground), lineWidth: 2)
          }
      }
    }
    .accessibilityLabel(Text(verbatim: label))
    .accessibilityAddTraits(.isSelected)
    .buttonStyle(.plain)
  }
}
