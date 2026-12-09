import SwiftUI

/// The trophy: its medal at the tier reached, how many wins, the way to the next rim, and every win,
/// newest first, a page at a time.
struct TrophySheet: View {
  @Environment(BuddyStore.self) private var store

  let trophy: ChallengeWinsTrophy

  @ScaledMetric(relativeTo: .largeTitle) private var medal = 96.0

  var body: some View {
    DetailsSheet(title: Text(CollectionCopy.challengeWins)) {
      Section {
        VStack(spacing: 24) {
          VStack(spacing: 8) {
            ChallengeMedal(tier: MedalTier(trophy.tier))
              .frame(width: medal, height: medal)
              .layoutBlock(.graphic)

            BigQuantity(trophy.count.formatted(.number.locale(.appLanguage)), style: .momentReadout)
              .layoutBlock(.readout)
          }
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(CollectionCopy.challengeWins))
          .accessibilityValue(Text(trophy.count, format: .number))

          TrophyLadder(count: trophy.count)
            .layoutBlock(.graphic)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }

      WinRows()
    }
    // A first page that didn't load is asked for again each time the sheet opens.
    .loads(store.wins, refreshable: false, retriesAFailure: true)
  }
}

/// Each rim's medal joined to the next by a meter of the wins between them: reached in color, the
/// rest outlined over the wins they need.
private struct TrophyLadder: View {
  let count: Int

  @ScaledMetric(relativeTo: .body) private var medal = 32.0

  var body: some View {
    HStack(alignment: .top, spacing: 8) {
      ForEach(Array(MedalTier.allCases.enumerated()), id: \.element) { index, tier in
        if index > 0 {
          let previous = MedalTier.allCases[index - 1].reachedAt

          Meter(
            value: Double(min(max(count - previous, 0), tier.reachedAt - previous)),
            total: Double(tier.reachedAt - previous)
          )
          .frame(minWidth: 24)
          .padding(.top, medal / 2 - 3)
          .accessibilityHidden(true)
        }

        let reached = count >= tier.reachedAt

        VStack(spacing: 4) {
          ChallengeMedal(tier: tier, tone: reached ? .color : .outline)
            .frame(width: medal, height: medal)

          Text(reached ? "" : tier.reachedAt.formatted(.number.locale(.appLanguage)))
            .typeStyle(.small.monospaced())
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityHidden(reached)
        .accessibilityLabel(
          Text(
            "\(tier.reachedAt) wins", tableName: "Buddy",
            comment: "A medal of the Challenge wins trophy not reached yet, with the wins it needs."
          )
        )
      }
    }
    .frame(maxWidth: 320)
  }
}

/// A win's row: the fight's title, else its kind, else the day alone. Earlier wins come with
/// "Show earlier wins".
private struct WinRows: View {
  @Environment(BuddyStore.self) private var store

  var body: some View {
    if let page = store.wins.value {
      Section {
        ForEach(page.wins, id: \.id) { win in
          let date = PlanDate.moment(win.earnedAt)

          if let name = win.name {
            ListRow(name) {
              EmptyView()
            } trailing: {
              Text(date)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
            }
            .accessibilityElement(children: .combine)
          } else {
            ListRow(date)
          }
        }
      }

      if page.nextCursor != nil {
        Section {
          VStack(alignment: .leading, spacing: 8) {
            if store.nextWins == .failed {
              FailureLine(
                message: LocalizedStringResource(
                  "Couldn't load more wins. Try again.", table: "Buddy",
                  comment: "Earlier challenge wins didn't load")
              )
              .typeStyle(.note)
            }

            BusyButton(isBusy: store.nextWins == .loading) {
              Task { await store.loadMoreWins() }
            } label: {
              Text(
                "Show earlier wins", tableName: "Buddy",
                comment: "A button under the list of challenge wins that loads older wins.")
            }
            .buttonStyle(.outline)
            .controlSize(.small)
          }
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        }
      }
    } else if case .failed = store.wins.state {
      Section {
        BuddyListFailure { await store.wins.refresh() }
      }
    } else if store.wins.state == .loading {
      Section {
        ProgressView()
          .frame(maxWidth: .infinity)
          .listRowBackground(Color.clear)
      }
    }
  }
}
