import SwiftUI

/// Main's onboarding `MissionsRow`: the buddy in the current mission's ring, "Missions", the next
/// step under it and the current mission's count. It opens the sheet on the current mission.
struct OnboardingMissionsRow: View {
  let missions: OnboardingMissions
  @Binding var isOpen: Bool
  var onDismiss: (() -> Void)?
  /// Closes the sheet, then opens where the step is done.
  let open: (OnboardingMissions.Step) -> Void
  /// Skips missions or steps by key, or brings one back; the reply is the missions after it.
  let skip: ([String]) async -> Bool
  let restore: (String) async -> Bool

  @Environment(LearnerSummaryStore.self) private var learner
  @ScaledMetric(relativeTo: .body) private var markSize = 32.0

  var body: some View {
    let current = missions.current

    Button {
      isOpen = true
    } label: {
      ListRow(
        Text("Missions", tableName: "Today", comment: "Today's row of the day's missions"),
        description: missions.next.map { next in
          Text(
            "Next: \(next.step.name(buddy: learner.buddyDisplayName))", tableName: "Today",
            comment: "Under Today's Missions row: the next onboarding mission step to do")
        }
      ) {
        MissionsRing(done: current?.done ?? 0, total: current?.total ?? 0, lineWidth: markSize / 16)
        {
          BuddyCharacter(
            look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face)
        }
        .frame(width: markSize, height: markSize)
        .accessibilityHidden(true)
      } trailing: {
        if let current {
          Text("\(current.done) of \(current.total)", tableName: "DesignSystem")
        }
      }
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .tint(.primary)
    .padsItselfAsDividedRow()
    .sheet(isPresented: $isOpen, onDismiss: onDismiss) {
      OnboardingMissionsSheet(missions: missions, open: open, skip: skip, restore: restore)
    }
  }
}

/// "Daily missions start tomorrow.": Today's row the day the onboarding missions end.
struct DailyMissionsTomorrow: View {
  var body: some View {
    ListRow(
      Text(
        "Daily missions start tomorrow.", tableName: "Today",
        comment: "Today's missions row the day the learner finished or skipped every first mission")
    ) {
      RowSymbol("calendar")
    }
    .paddedAsDividedRow()
  }
}

/// Main's `OnboardingMissionsSheet`: open on the current mission, its steps under its bar of
/// arcs, the next one tinted; the other missions one row each. "Skip this mission" sits at the
/// open mission's foot, and the ⋯ menu has "Skip a step" and "Skip all".
private struct OnboardingMissionsSheet: View {
  let missions: OnboardingMissions
  let open: (OnboardingMissions.Step) -> Void
  let skip: ([String]) async -> Bool
  let restore: (String) async -> Bool

  @Environment(\.dismiss) private var dismiss
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var expanded: OnboardingMissions.MissionKey?
  @State private var request = VisitRequest<Bool>()

  private var shown: OnboardingMissions.MissionKey? {
    expanded ?? missions.current?.key
  }

  var body: some View {
    NavigationStack {
      ZoonkList {
        ForEach(missions.missions) { mission in
          if mission.key == shown {
            openMission(mission)
          } else {
            Section {
              collapsed(mission)
            }
          }
        }
      }
      .disabled(request.isRunning)
      .navigationTitle(
        Text("Missions", tableName: "Today", comment: "Today's row of the day's missions")
      )
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          menu
        }
      }
      .sheetClose { dismiss() }
      .saveFailedAlert(
        isPresented: Binding(
          get: { request.outcome == false }, set: { if !$0 { request.outcome = nil } }))
    }
    .presentationDetents([.large])
    .zoonkSheet()
    .onDisappear { request.leave() }
  }

  private var menu: some View {
    Menu {
      if let mission = missions.missions.first(where: { $0.key == shown }),
        case let open = mission.steps.filter({ $0.state == .open }), !open.isEmpty
      {
        Menu {
          ForEach(open) { step in
            Button(step.key.name(buddy: learner.buddyDisplayName)) {
              run { await skip([step.key.rawValue]) }
            }
          }
        } label: {
          Label {
            Text(
              "Skip a step", tableName: "Today", comment: "Opens the steps of a mission to skip one"
            )
          } icon: {
            Image(systemName: "forward.end")
          }
        }
      }

      Button {
        run { await skip(missions.missions.filter { $0.state == .open }.map(\.key.rawValue)) }
      } label: {
        Label {
          Text(
            "Skip all", tableName: "Today",
            comment: "Skips every onboarding mission left; daily missions start tomorrow")
        } icon: {
          Image(systemName: "nosign")
        }
      }
    } label: {
      Label {
        Text("More", tableName: "Today", comment: "[other-options] Opens the missions' menu")
      } icon: {
        Image(systemName: "ellipsis")
      }
    }
  }

  @ViewBuilder
  private func openMission(_ mission: OnboardingMissions.Mission) -> some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        HStack(alignment: .firstTextBaseline) {
          Text(mission.key.name)
            .typeStyle(.sectionTitle)
            .frame(maxWidth: .infinity, alignment: .leading)

          Text("\(mission.done) of \(mission.total)", tableName: "DesignSystem")
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }

        MeterParts(
          parts: mission.steps.map { step in
            .init(fill: step.state == .done ? .color(.brain) : .track)
          },
          height: 6, gap: 6
        )
        .frame(height: 6)
        .accessibilityHidden(true)
      }
      .accessibilityElement(children: .combine)
      .listRowSeparator(.hidden)

      ForEach(mission.steps) { step in
        stepRow(step, in: mission.key)
          .listRowSeparator(.hidden)
      }

      Button {
        run {
          mission.state == .skipped
            ? await restore(mission.key.rawValue) : await skip([mission.key.rawValue])
        }
      } label: {
        Group {
          if mission.state == .skipped {
            Text(
              "Bring this mission back", tableName: "Today",
              comment: "Brings back a skipped onboarding mission")
          } else {
            Text("Skip this mission", tableName: "Today", comment: "Skips one onboarding mission")
          }
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .listRowSeparator(.hidden)
    }
  }

  @ViewBuilder
  private func stepRow(_ step: OnboardingMissions.Step, in mission: OnboardingMissions.MissionKey)
    -> some View
  {
    let name = Text(step.key.name(buddy: learner.buddyDisplayName))
    let isNext = missions.next?.step == step.key && missions.next?.mission == mission

    switch step.state {
    case .done:
      ListRow(name) {
        MissionCheck()
      }
      .foregroundStyle(.mutedForeground)
      .accessibilityValue(
        Text("Done", tableName: "Today", comment: "[completion-status] A mission that's done"))
    case .skipped:
      ListRow(name) {
        RowSymbol(step.key.symbol)
      } trailing: {
        Button {
          run { await restore(step.key.rawValue) }
        } label: {
          Text("Bring back", tableName: "Today", comment: "Brings back a skipped mission step")
            .typeStyle(.meta)
        }
        .buttonStyle(.borderless)
      }
      .opacity(0.6)
    case .open where step.canOpen:
      Button {
        open(step)
      } label: {
        ListRow(name, titleStyle: isNext ? .rowTitle.weight(.semibold) : .rowTitle) {
          RowSymbol(step.key.symbol)
            .foregroundStyle(isNext ? Color.brain : Color(.foreground))
        }
        .disclosureChevron()
        .contentShape(.rect)
      }
      .tint(.primary)
      .listRowBackground(isNext ? Color.brain.opacity(0.1) : nil)
    default:
      ListRow(name) {
        RowSymbol(step.key.symbol)
      } trailing: {
        if let reason = step.blockedReason(in: mission) {
          HStack(spacing: 6) {
            reason
              .typeStyle(.meta)
            Image(systemName: "lock")
              .accessibilityHidden(true)
          }
          .foregroundStyle(.mutedForeground)
        }
      }
      .foregroundStyle(.mutedForeground)
    }
  }

  private func collapsed(_ mission: OnboardingMissions.Mission) -> some View {
    Button {
      expanded = mission.key
    } label: {
      ListRow(Text(mission.key.name)) {
        EmptyView()
      } trailing: {
        switch mission.state {
        case .done:
          MissionCheck()
        case .skipped:
          Text("Skipped", tableName: "Today", comment: "An onboarding mission the learner skipped")
            .typeStyle(.meta)
        default:
          HStack(spacing: 12) {
            Text("\(mission.done) of \(mission.total)", tableName: "DesignSystem")

            Image(systemName: "chevron.down")
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
          }
        }
      }
      .contentShape(.rect)
    }
    .tint(.primary)
  }

  private func run(_ write: @escaping @MainActor () async -> Bool) {
    request.run {
      await write() ? nil : false
    }
  }
}

/// A done step's or mission's mark: a violet disc with a check.
private struct MissionCheck: View {
  @ScaledMetric(relativeTo: .body) private var size = 22.0

  var body: some View {
    Image(systemName: "checkmark")
      .font(.system(size: size * 0.45, weight: .bold))
      .foregroundStyle(Color(.systemBackground))
      .frame(width: size, height: size)
      .background(.brain, in: .circle)
      .accessibilityHidden(true)
  }
}
