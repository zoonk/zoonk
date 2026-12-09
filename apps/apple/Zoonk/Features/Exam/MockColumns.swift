import SwiftUI

/// Main's `MockColumnsChart`: the exam's mocks in the order they come, each taken one a column
/// filled to its share and opening its result, the running one with a play mark, the next one
/// dashed with a calendar, the mocks still planned as stubs and the exam's flag at the end.
struct MockColumns: View {
  /// Past this many columns their labels would touch, so only the newest keeps its words.
  private static let labeledColumns = 4
  /// Past this many stubs their gaps would take the row, so they close up.
  private static let roomyStubs = 14

  let exam: ExamView
  /// Where a column leads; from a sheet, it closes the sheet first.
  let open: (AppRoute) -> Void

  @ScaledMetric(relativeTo: .body) private var barHeight = 96.0
  @ScaledMetric(relativeTo: .caption) private var labelHeight = 20.0

  static func has(_ exam: ExamView) -> Bool {
    !exam.mocks.isEmpty || !exam.runningMocks.isEmpty || exam.nextMock != nil
  }

  var body: some View {
    let taken = exam.mocks.sorted { $0.finishedAt < $1.finishedAt }
    let labeled =
      taken.count + exam.runningMocks.count + (exam.nextMock == nil ? 0 : 1)
      <= Self.labeledColumns
    let stubs = exam.remainingPlannedMocks ?? 0

    HStack(alignment: .bottom, spacing: 10) {
      ForEach(taken) { mock in
        TakenColumn(
          mock: mock, labeled: labeled || mock.id == taken.last?.id, metrics: metrics, open: open)
      }

      ForEach(exam.runningMocks) { running in
        RunningColumn(running: running, metrics: metrics, open: open)
      }

      if let next = exam.nextMock {
        NextColumn(
          next: next, isCurrent: exam.runningMocks.isEmpty, metrics: metrics, open: open)
      }

      if stubs > 0 {
        stubsView(stubs)
      }

      if let first = exam.days.first {
        flag(first)
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }

  private var metrics: ColumnMetrics {
    ColumnMetrics(bar: barHeight, label: labelHeight)
  }

  private func stubsView(_ count: Int) -> some View {
    HStack(alignment: .bottom, spacing: count > Self.roomyStubs ? 2 : 6) {
      ForEach(0..<count, id: \.self) { _ in
        Capsule()
          .fill(Color.muted)
          .frame(minWidth: 2, maxWidth: 12)
          .frame(height: 28)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .frame(height: barHeight, alignment: .bottom)
    .padding(.bottom, labelHeight + 6)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "\(count) more mock exams planned before the exam", tableName: "Exam",
        comment: "The mocks the plan still holds before the exam, drawn as small stubs"))
  }

  private func flag(_ day: ExamView.Day) -> some View {
    let today = PlanDate.today()
    let dayText = PlanDate.text(day.date, today: today)
    let shown =
      exam.daysEstimated && !exam.namedMonth
      ? String(
        localized: "~\(dayText)", table: "Plan",
        comment: "An estimated day or month, like '~Nov 20'")
      : dayText
    let date =
      exam.namedMonth
      ? PlanDate.monthText(day.date, today: today)
      : exam.daysEstimated
        ? String(
          localized: "About \(dayText)", table: "Plan",
          comment:
            "[date-estimate] An estimated day, read aloud; the argument is a day like 'Nov 20'")
        : shown

    return VStack(spacing: 6) {
      Color.clear.frame(height: labelHeight)
      Image(systemName: "flag")
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
        .padding(.bottom, 20)
        .frame(height: barHeight, alignment: .bottom)
      ColumnLabel(text: exam.namedMonth ? nil : shown, height: labelHeight)
    }
    .fixedSize(horizontal: true, vertical: false)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: date))
  }
}

private struct ColumnMetrics {
  let bar: Double
  let label: Double
}

private struct ColumnLabel: View {
  var text: String?
  var isStrong = false
  var isSans = false
  let height: Double

  var body: some View {
    Text(verbatim: text ?? "")
      .typeStyle(isSans ? .meta : .data)
      .fontWeight(isStrong ? .medium : nil)
      .foregroundStyle(isStrong ? Color(.foreground) : .mutedForeground)
      .lineLimit(1)
      .fixedSize()
      .frame(height: height)
  }
}

/// A column's body: the column itself narrows as more come, and its labels may run past it.
private struct ColumnBody<Bar: View>: View {
  let top: ColumnLabel
  let bottom: ColumnLabel
  let metrics: ColumnMetrics
  @ViewBuilder let bar: Bar

  var body: some View {
    VStack(spacing: 6) {
      top
        .frame(width: 0)
      bar
        .frame(maxWidth: .infinity)
        .frame(height: metrics.bar)
        .clipShape(.rect(cornerRadius: 8))
      bottom
        .frame(width: 0)
    }
    .frame(minWidth: 12, maxWidth: 48)
    .contentShape(.rect)
  }
}

private struct TakenColumn: View {
  let mock: ExamMockSummary
  let labeled: Bool
  let metrics: ColumnMetrics
  let open: (AppRoute) -> Void

  var body: some View {
    let share = share
    let percent = share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
    let date = PlanDate.moment(mock.finishedAt)
    let subject = mock.shape?.kind == .area ? mock.shape?.area : nil

    let column = ColumnBody(
      top: ColumnLabel(text: labeled ? percent : nil, isStrong: true, height: metrics.label),
      bottom: ColumnLabel(text: labeled ? date : nil, height: metrics.label),
      metrics: metrics
    ) {
      ZStack(alignment: .bottom) {
        Color.muted
        RoundedRectangle(cornerRadius: 8)
          .fill(Color.success)
          .frame(height: metrics.bar * max(share, 0.04))
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: [MockLabels.title(number: mock.number), subject, percent, date]
          .compactMap(\.self).joined(separator: ", ")))

    if let blockId = mock.blockId {
      Button {
        open(.mock(blockId: blockId))
      } label: {
        column
      }
      .buttonStyle(.plain)
    } else {
      column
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
  let metrics: ColumnMetrics
  let open: (AppRoute) -> Void

  var body: some View {
    Button {
      open(.mock(blockId: running.id))
    } label: {
      ColumnBody(
        top: ColumnLabel(height: metrics.label),
        bottom: ColumnLabel(
          text: String(localized: "Continue", table: "Exam", comment: "A running mock"),
          isStrong: true, isSans: true, height: metrics.label),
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
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          "Continue \(MockLabels.title(number: running.number)): \(running.answered) of \(running.questions) answered",
          tableName: "Exam", comment: "A running mock's column on the exam page")
      )
      .accessibilityAddTraits(.isSelected)
    }
    .buttonStyle(.plain)
  }
}

private struct NextColumn: View {
  let next: ExamView.NextMock
  let isCurrent: Bool
  let metrics: ColumnMetrics
  let open: (AppRoute) -> Void

  var body: some View {
    let date = next.date.map { PlanDate.text($0, today: PlanDate.today()) }

    Button {
      open(.challenge(planItemId: next.planItemId, sessionId: nil))
    } label: {
      ColumnBody(
        top: ColumnLabel(height: metrics.label),
        bottom: ColumnLabel(text: date, height: metrics.label),
        metrics: metrics
      ) {
        Image(systemName: "calendar")
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .padding(.bottom, 10)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
          .overlay {
            RoundedRectangle(cornerRadius: 8)
              .strokeBorder(
                Color(.foreground).opacity(0.3), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
          }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          verbatim: [
            String(
              localized: "Next mock exam", table: "Exam",
              comment: "Spoken first on the next mock's column, then its date and size"),
            date,
            String(
              localized: "\(next.questions) questions", table: "Exam",
              comment: "[assessment-count] The number of questions in an exam or a mock exam."),
          ].compactMap(\.self).joined(separator: ", "))
      )
      .accessibilityAddTraits(isCurrent ? .isSelected : [])
    }
    .buttonStyle(.plain)
  }
}
