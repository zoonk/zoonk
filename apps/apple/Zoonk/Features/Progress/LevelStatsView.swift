import SwiftUI

struct LevelStatsView: View {
  @Environment(ProgressStore.self) private var progress

  var body: some View {
    StatsContent(state: progress.level.state, retry: { await progress.level.refresh() }) { level in
      LevelProgression(level: level)
    }
    .loads(progress.level)
  }
}

extension LevelProgress {
  /// From 0 to 1, full at the last level.
  var share: Double {
    isMaxLevel ? 1 : min(max(Double(progressInLevel) / Double(max(bpPerLevel, 1)), 0), 1)
  }
}

/// Main's `LevelProgression`: the level and belt as one readout with the learner's Brain Power,
/// the belt with a stripe per level, what the next level takes, and every belt.
private struct LevelProgression: View {
  let level: LevelProgress

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      ReadoutRow {
        BigQuantity(
          String(
            localized: "\(level.level) \(String(localized: level.belt.localizedTitle))",
            table: "Progress", locale: .appLanguage,
            comment:
              "[belt-readout] The learner's level inside their belt, from 1 to 10, then the belt, as in “4 Yellow belt”. It heads the Level page as a big number."
          ))
      } end: {
        Text(
          "\(level.totalBrainPower.formatted(.number.locale(.appLanguage))) Brain Power (BP)",
          tableName: "Progress",
          comment:
            "The learner's Brain Power atop the Level page. The unit's short form follows its full name in parentheses, since the rest of the page uses the short form alone, such as “4,340 Brain Power (BP)”. A language whose short form is the full name leaves the parentheses out."
        )
        .typeStyle(.rowTitle.monospacedDigit())
        .foregroundStyle(.brainText)
      }
      .accessibilityElement(children: .combine)

      LevelBelt(
        belt: level.belt, level: level.level, share: level.isMaxLevel ? nil : level.share,
        marked: true
      )
      .frame(maxWidth: 320)
      .frame(maxWidth: .infinity)
    }

    NextLevel(level: level)

    VStack(alignment: .leading, spacing: sectionTitleGap) {
      SectionTitle(
        Text("Belts", tableName: "Progress", comment: "Title of the belts on the Level page")
      ) {
        if let next = level.nextBelt {
          Text(
            "\(String(localized: next.belt.shortTitle)) at \(next.startBrainPower.formatted(.number.locale(.appLanguage))) BP",
            tableName: "Progress",
            comment:
              "Where the next belt starts, with the belt's short name and the unit's short form, such as “Orange at 7,500 BP”."
          )
        }
      }

      BeltRack(current: level.belt)
    }
  }
}

/// The next number to reach, or on a belt's tenth the next belt, and how much Brain Power is left.
private struct NextLevel: View {
  let level: LevelProgress

  private var title: Text {
    if level.level == 10, let next = level.nextBelt {
      Text(next.belt.localizedTitle)
    } else {
      Text(
        "Level \(level.level + 1)", tableName: "Progress",
        comment: "The next level to reach, on the Level page")
    }
  }

  var body: some View {
    if level.isMaxLevel {
      Label {
        Text("Every belt earned", tableName: "Progress")
      } icon: {
        StatusMark(status: .done)
      }
      .typeStyle(.rowTitle)
    } else {
      VStack(alignment: .leading, spacing: sectionTitleGap) {
        SectionTitle(title) {
          Text(
            "\(level.bpToNextLevel.formatted(.number.locale(.appLanguage))) BP to go",
            tableName: "Progress",
            comment:
              "How much Brain Power is left to the next level, with the unit's short form, such as “160 BP to go”."
          )
        }

        Meter(value: level.share, fill: .brain, height: 8)
      }
      .accessibilityElement(children: .combine)
    }
  }
}
