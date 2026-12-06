import SwiftUI

/// In main's order.
enum StatsSection: Hashable {
  case level
  case energy
  case activity
  case score
  case patterns

  var title: LocalizedStringResource {
    switch self {
    case .level:
      LocalizedStringResource(
        "Level", table: "Progress", comment: "Title of the stat with the learner's belt and level")
    case .energy:
      LocalizedStringResource(
        "Energy", table: "Progress", comment: "Title of the stat with the learner's Energy")
    case .activity:
      LocalizedStringResource(
        "Activity", table: "Progress",
        comment: "Title of the stat with the learner's study days, lessons and time")
    case .score:
      LocalizedStringResource(
        "Right answers", table: "Progress",
        comment: "[accuracy-rate] Statistics row: the share of answers right")
    case .patterns:
      LocalizedStringResource(
        "Patterns", table: "Progress",
        comment: "Title of the stat with when the learner answers best")
    }
  }
}

extension EnvironmentValues {
  /// How the overview opens a stat: beside it in two columns, on top of it in one.
  @Entry var statsSectionOpen: StatsSectionOpen?
  /// The one stat a page shows, which heads it; the overview has none.
  @Entry var statsSection: StatsSection?
}

/// Two compare by the stat shown, so a new closure alone doesn't redraw the tiles.
struct StatsSectionOpen: Equatable {
  /// The stat beside the overview, outlined; none in one column.
  let shown: StatsSection?
  let open: (StatsSection) -> Void

  static func == (lhs: Self, rhs: Self) -> Bool { lhs.shown == rhs.shown }
}

struct StatsSectionLink<Label: View>: View {
  @Environment(\.statsSectionOpen) private var sectionOpen

  let section: StatsSection
  @ViewBuilder let label: Label

  var body: some View {
    Button {
      sectionOpen?.open(section)
    } label: {
      label
    }
  }
}
