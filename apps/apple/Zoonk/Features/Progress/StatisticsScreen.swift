import SwiftUI

/// Every number covers all of the learner's goals.
struct StatisticsScreen: View {
  @Environment(AppRouter.self) private var router

  /// A sidebar's statistic: in one column it's its own page, with no overview behind it.
  private let routed: StatsSection?
  /// The one pick: beside the overview in two columns (Level when none), on top of it in one,
  /// where Back clears it, so a resize keeps it either way.
  @State private var picked: StatsSection?

  init(section: StatsSection? = nil) {
    routed = section
    _picked = State(initialValue: section)
  }

  var body: some View {
    PaneSplit {
      overview
        .environment(\.statsSectionOpen, StatsSectionOpen(shown: picked ?? .level, open: pick))
        // Each pane is about a phone wide, so the overview and the stat take their phone layouts.
        .environment(\.horizontalSizeClass, .compact)
    } secondary: {
      page(picked ?? .level)
        .environment(\.horizontalSizeClass, .compact)
    } single: {
      if let routed, picked == routed {
        pushed(routed)
      } else {
        overview
          .environment(\.statsSectionOpen, StatsSectionOpen(shown: nil, open: pick))
          .navigationDestination(item: $picked) { section in
            pushed(section)
          }
      }
    }
  }

  /// A statistic the sidebar lists opens at its own row, so the row marked is the one shown.
  private func pick(_ section: StatsSection) {
    if router.sidebarTabs.contains(.stats(section)) {
      router.open(.statistics(section: section))
    } else {
      picked = section
    }
  }

  private var overview: some View {
    StatsOverview()
      .barTitleAfterHero(String(localized: AppTab.statistics.title))
  }

  private func pushed(_ section: StatsSection) -> some View {
    page(section)
      .barTitleAfterHero(String(localized: section.title))
  }

  private func page(_ section: StatsSection) -> some View {
    Group {
      switch section {
      case .level:
        LevelStatsView()
      case .energy:
        EnergyStatsView()
      case .activity:
        ActivityStatsView()
      case .score:
        ScoreStatsView()
      case .patterns:
        PatternsStatsView()
      }
    }
    .environment(\.statsSection, section)
  }
}

private struct StatsOverview: View {
  @Environment(ProgressStore.self) private var progress
  @Environment(AppRouter.self) private var router

  var body: some View {
    content
      .loads(progress.activity, progress.level, progress.energy, progress.score, progress.patterns)
  }

  @ViewBuilder
  private var content: some View {
    if !isSettled {
      StatsLoading()
    } else if case .failed(let failure) = progress.activity.state {
      StatsFailure(failure: failure) {
        async let activity: Void = progress.activity.refresh()
        async let level: Void = progress.level.refresh()
        async let energy: Void = progress.energy.refresh()
        async let score: Void = progress.score.refresh()
        async let patterns: Void = progress.patterns.refresh()
        _ = await (activity, level, energy, score, patterns)
      }
    } else {
      let activity = progress.activity.value
      let studied = (activity?.summary.learningDays ?? 0) > 0 || progress.level.value != nil

      let page = StatsPage {
        PageHeader(AppTab.statistics.title)

        DividedRows {
          LevelStatRow(level: progress.level.value)
          EnergyStatRow(energy: studied ? progress.energy.value : nil)
          DaysStudiedStatRow(activity: activity)
          RightAnswersStatRow(score: progress.score.value?.performance)
          BestDayStatRow(patterns: progress.patterns.value)
        }
      }

      if studied {
        page
      } else {
        page.bottomBar {
          Button {
            router.showRoot(of: .learn)
          } label: {
            Text(
              "Start a lesson", tableName: "Progress",
              comment: "Main action on Statistics before any lesson")
          }
          .buttonStyle(.mainAction)
        }
      }
    }
  }

  /// Whether every read has an answer, so the overview draws once instead of row by row.
  private var isSettled: Bool {
    func settled<Value>(_ state: LoadState<Value>) -> Bool {
      switch state {
      case .idle, .loading: false
      case .loaded, .empty, .failed: true
      }
    }

    return settled(progress.activity.state) && settled(progress.level.state)
      && settled(progress.energy.state) && settled(progress.score.state)
      && settled(progress.patterns.state)
  }
}

/// Main's `StatRow`: a stat's mark, its name and its value. `drawing` is for rows that share one
/// measure, where a meter compares them.
struct StatRow<Mark: View, Drawing: View>: View {
  var section: StatsSection?
  let title: Text
  /// Said before the value, for a mark that draws a fact, such as the belt's name.
  var markLabel: String?
  /// "–" while there's nothing to show.
  let value: String
  @ViewBuilder let mark: Mark
  @ViewBuilder let drawing: Drawing

  @ScaledMetric(relativeTo: .body) private var valueWidth = 48.0
  /// Main's `w-6` mark column: the belt, the battery and the symbols share one width, so every
  /// row's words start on one edge.
  @ScaledMetric(relativeTo: .body) private var markWidth = 24.0
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.statsSectionOpen) private var sectionOpen

  @ViewBuilder var body: some View {
    if let section {
      Button {
        sectionOpen?.open(section)
      } label: {
        row.disclosureChevron()
          .modifier(
            StatsSelection(
              section: section, shape: RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
            )
          )
          .paddedAsDividedRow()
      }
      .buttonStyle(.plain)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(title)
      .accessibilityValue(Text(verbatim: [markLabel, value].compactMap { $0 }.joinedFacts()))
      .accessibilityAddTraits(.isButton)
      .padsItselfAsDividedRow()
    } else {
      row
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(Text(verbatim: [markLabel, value].compactMap { $0 }.joinedFacts()))
    }
  }

  private var row: some View {
    let amount = Text(verbatim: value)

    return ListRow(title, valuePart: .declared, hasMark: Mark.self != EmptyView.self) {
      mark
        .frame(width: markWidth, alignment: isStacked ? .leading : .center)
    } trailing: {
      HStack(spacing: 12) {
        if Drawing.self != EmptyView.self, !dynamicTypeSize.isAccessibilitySize {
          drawing
            .frame(width: 80)
        }

        amount
          .layoutPart(.value, text: amount)
          .typeStyle(.data.weight(.medium))
          .foregroundStyle(Color(.foreground))
          // Beside the words, every value as wide as the widest, so the drawings end on one
          // edge; stacked under the words, on their edge.
          .frame(minWidth: isStacked ? nil : valueWidth, alignment: .trailing)
      }
    }
  }
}

extension StatRow where Drawing == EmptyView {
  init(
    section: StatsSection? = nil, title: Text, markLabel: String? = nil, value: String,
    @ViewBuilder mark: () -> Mark
  ) {
    self.init(section: section, title: title, markLabel: markLabel, value: value, mark: mark) {
      EmptyView()
    }
  }
}

struct StatRowMeter: View {
  let share: Double?
  let color: Color

  var body: some View {
    MeterParts(
      parts: [MeterParts.Part(fill: share.map { .share($0, color: color) } ?? .track)],
      height: 6)
  }
}

private let dash = "–"

private struct LevelStatRow: View {
  let level: LevelProgress?

  var body: some View {
    StatRow(
      section: .level, title: Text(StatsSection.level.title),
      markLabel: level.map { String(localized: $0.belt.localizedTitle) },
      value: level.map { "\($0.level)" } ?? dash
    ) {
      if let level {
        Belt(belt: level.belt).frame(width: 24)
      } else {
        Image(systemName: "circle").foregroundStyle(.faint)
      }
    }
  }
}

private struct EnergyStatRow: View {
  let energy: EnergyProgress?

  var body: some View {
    StatRow(
      section: .energy, title: Text(StatsSection.energy.title),
      value: energy.map { wholePercent($0.currentEnergy) } ?? dash
    ) {
      EnergyBattery(share: (energy?.currentEnergy ?? 0) / 100).frame(width: 24)
    }
  }
}

private struct DaysStudiedStatRow: View {
  let activity: ActivityProgress?

  var body: some View {
    let days = activity?.summary.learningDays ?? 0

    StatRow(
      section: .activity, title: Text("Days studied", tableName: "Progress"),
      value: days > 0 ? days.formatted(.number.locale(.appLanguage)) : dash
    ) {
      Image(systemName: "calendar.badge.checkmark").foregroundStyle(.success)
    }
  }
}

private struct RightAnswersStatRow: View {
  let score: ScorePerformance?

  var body: some View {
    StatRow(
      section: .score,
      title: Text(
        "Right answers", tableName: "Progress",
        comment: "[accuracy-rate] Statistics row: the share of answers right"),
      value: score.map { metricPercent($0.score) } ?? dash
    ) {
      Image(systemName: "checkmark.circle").foregroundStyle(.success)
    }
  }
}

private struct BestDayStatRow: View {
  let patterns: ScorePatterns?

  var body: some View {
    StatRow(
      section: .patterns,
      title: patterns?.bestDayTitle ?? Text("Best day", tableName: "Progress"),
      value: value
    ) {
      Image(systemName: "crown").foregroundStyle(.mutedForeground)
    }
  }

  private var value: String {
    guard let patterns else { return dash }

    switch patterns.dayVerdict {
    case .best:
      return patterns.bestDays.map { $0.localizedShortTitle() }.formatted(
        .list(type: .and, width: .short).locale(.appLanguage))
    case .even:
      return ScorePatterns.similarScores
    case .notEnough:
      return dash
    }
  }
}

private struct StatsSelection<Outline: InsettableShape>: ViewModifier {
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.statsSectionOpen) private var sectionOpen

  let section: StatsSection
  let shape: Outline

  func body(content: Content) -> some View {
    let isShown = sectionOpen?.shown == section

    content
      .background {
        if isShown {
          if contrast == .increased {
            shape.strokeBorder(.input, lineWidth: 1).padding(-6)
          } else {
            shape.fill(.selectedTint).padding(-6)
          }
        }
      }
      .accessibilityAddTraits(isShown ? .isSelected : [])
  }
}
