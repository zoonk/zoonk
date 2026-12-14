import SwiftUI

struct EnergyStatsView: View {
  @Environment(ProgressStore.self) private var progress

  var body: some View {
    StatsContent(state: progress.energy.state, retry: { await progress.energy.refresh() }) {
      energy in
      EnergyToday(currentEnergy: energy.currentEnergy)
      Text(
        "Right answers charge your buddy’s battery. Mistakes and days off drain it.",
        tableName: "Progress", comment: "How the learner changes the battery on Energy."
      )
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
      EnergyChart(days: Array(energy.days.suffix(30)))
    }
    .loads(progress.energy)
  }
}

/// Today's Energy as its battery beside the number.
private struct EnergyToday: View {
  let currentEnergy: Double

  @ScaledMetric(relativeTo: .largeTitle) private var batteryWidth = 96.0

  var body: some View {
    HStack(spacing: 20) {
      EnergyBattery(share: currentEnergy / 100, size: .object)
        .frame(width: batteryWidth)

      BigQuantity(
        String(
          localized: "\(wholePercent(currentEnergy)) today", table: "Progress",
          comment: "[energy-level] The buddy's Energy now, as a big number, such as “72% today”."))
    }
    .accessibilityElement(children: .combine)
  }
}

/// The past 30 days as bars, today's solid, under a dashed line at 100%; beside the title, how
/// many of them were full.
private struct EnergyChart: View {
  let days: [EnergyProgressDay]

  @Environment(ChartInspection.self) private var inspection
  @Namespace private var chart
  @ScaledMetric(relativeTo: .body) private var plotHeight = 112.0

  private var today: String { PlanDate.today() }

  private var fullDays: Int { days.count { ($0.energy ?? 0) >= 100 } }

  private var inspected: Int? {
    inspection.index(in: chart).flatMap { days.indices.contains($0) ? $0 : nil }
  }

  private var activeIndex: Int { inspected ?? max(days.count - 1, 0) }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .center, spacing: 12) {
        Text("Past 30 days", tableName: "Progress", comment: "Title of the Energy chart")
          .typeStyle(.sectionTitle)
          .accessibilityAddTraits(.isHeader)

        Spacer(minLength: 0)

        HStack(spacing: 6) {
          EnergyBattery(share: 1).frame(width: 20)
          Text(fullText)
        }
        .typeStyle(.meta.monospacedDigit())
        .foregroundStyle(.mutedForeground)
      }

      VStack(spacing: 8) {
        Line()
          .stroke(Color.faint, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
          .frame(height: 1)
          .accessibilityHidden(true)

        GeometryReader { geometry in
          plot(width: geometry.size.width)
        }
        .frame(height: plotHeight)

        HStack {
          Text(days.first.map { PlanDate.text($0.date.id, today: today) } ?? "")
          Spacer()
          Text("Today", tableName: "Progress", comment: "Under the Energy chart's last bar")
        }
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
      }
    }
  }

  private var fullText: String {
    String(
      localized: "Full on \(fullDays) days", table: "Progress", locale: .appLanguage,
      comment:
        "Beside the title of an Energy chart of the past 30 days, after a small full battery: on how many of those days the buddy's Energy reached 100%, such as “Full on 3 days”."
    )
  }

  private func plot(width: Double) -> some View {
    let gap = 2.0
    let bar = max((width - gap * Double(max(days.count - 1, 0))) / Double(max(days.count, 1)), 1)

    func rect(_ index: Int) -> CGRect {
      CGRect(x: Double(index) * (bar + gap), y: 0, width: bar, height: plotHeight)
    }

    return Canvas { context, size in
      if let inspected {
        context.fill(
          Path(roundedRect: rect(inspected), cornerRadius: 2), with: .color(.muted))
      }

      for (index, day) in days.enumerated() {
        let slot = rect(index)

        if let energy = day.energy {
          let height = max(2, size.height * min(energy, 100) / 100)
          context.fill(
            Path(
              roundedRect: CGRect(
                x: slot.minX, y: size.height - height, width: bar, height: height),
              cornerRadius: 2),
            with: .color(index == days.count - 1 ? Color.energy : Color.energy.opacity(0.4)))
        } else {
          context.fill(
            Path(
              roundedRect: CGRect(x: slot.minX, y: size.height - 4, width: bar, height: 4),
              cornerRadius: 2),
            with: .color(.surface3))
        }
      }
    }
    .background {
      Color.clear.chartTooltip(inspected.map { detail(days[$0]) }, at: rect(inspected ?? 0))
    }
    .contentShape(.rect)
    .gesture(
      SpatialTapGesture().onEnded { tap in
        let index = Int(tap.location.x / (bar + gap))
        if days.indices.contains(index) {
          inspection.inspect(index, in: chart)
        } else {
          inspection.close(chart)
        }
      }
    )
    .chartPointKeys([.leftArrow, .rightArrow], in: chart, from: activeIndex) { index, key in
      key == .leftArrow ? max(index - 1, 0) : min(index + 1, days.count - 1)
    }
    .accessibilityElement()
    .accessibilityLabel(Text("Energy by day", tableName: "Progress"))
    .accessibilityValue(days.indices.contains(activeIndex) ? detail(days[activeIndex]).spoken : "")
    .accessibilityAdjustableAction { direction in
      switch direction {
      case .increment: inspection.inspect(min(activeIndex + 1, days.count - 1), in: chart)
      case .decrement: inspection.inspect(max(activeIndex - 1, 0), in: chart)
      @unknown default: break
      }
    }
  }

  private func detail(_ day: EnergyProgressDay) -> ChartPointDetail {
    ChartPointDetail(
      label: PlanDate.text(day.date.id, today: today),
      value: day.energy.map {
        String(
          localized: "\(metricPercent($0)) Energy", table: "Progress",
          comment:
            "A calendar day's value, shown in a small tooltip under the day's date: the buddy's Energy that day, such as “72% Energy”."
        )
      }
        ?? String(
          localized: "No Energy recorded", table: "Progress",
          comment:
            "A calendar day's value, shown in a small tooltip under the day's date, for a day without an Energy value."
        ))
  }
}

private struct Line: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.midY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
    return path
  }
}
