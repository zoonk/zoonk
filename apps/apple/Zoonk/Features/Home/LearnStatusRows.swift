import SwiftUI

/// The sheets Learn's rows open. Learn presents them from above its panes: a resize or a fold draws
/// the rows again, and a sheet one of them presented closes with it.
enum LearnSheet: Identifiable {
  case examChoice
  case examMoment
  case focusTest
  case limit
  case page
  case sourceChange
  case missions
  case upload
  case week

  var id: Self { self }
}

enum LearnAfterSheet {
  case mission(StudyMission)
  case onboardingStep(OnboardingMissions.Opens)
  case open(AppRoute)
  case subscribe
}

struct LearnMissions: View {
  let view: LearnView
  let busy: LearnGoalView.Tap?
  let failed: LearnGoalView.Tap?
  let isBeside: Bool
  let open: (LearnSheet) -> Void
  let openMission: (StudyMission) -> Void

  var body: some View {
    if let missions = view.onboardingMissions, !missions.areOver {
      OnboardingMissionsRow(missions: missions) { open(.missions) }
    } else if view.dailyMissionsTomorrow {
      DailyMissionsTomorrow()
    } else if !view.missions.isEmpty {
      if isBeside {
        LearnMissionsSection(
          missions: view.missions, busy: mission(busy), startsEnabled: busy == nil,
          failed: mission(failed), open: openMission)
      } else {
        MissionsRow(missions: view.missions) { open(.missions) }
      }
    }
  }

  private func mission(_ tap: LearnGoalView.Tap?) -> StudyMission.Kind? {
    if case .mission(let kind) = tap { kind } else { nil }
  }
}

extension EnvironmentValues {
  /// Beside the stage, where a row's words start on the missions' edge and its mark reaches into
  /// the gap after it, as main's aside does.
  @Entry var isLearnAside = false

  var learnMarkSize: Double { isLearnAside ? 20 : 24 }
}

struct LearnRow<Mark: View, Value: View>: View {
  @Environment(\.isLearnAside) private var isAside

  let title: Text
  var description: Text?
  var allowance: Allowance?
  @ViewBuilder let mark: Mark
  @ViewBuilder let value: Value

  var body: some View {
    RowLayout(stackedMarkSpacing: 8) {
      mark.foregroundStyle(.mutedForeground)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .frame(
          width: isAside ? MarkColumnMetrics.width : StageLessons.markSize,
          height: StageLessons.markSize, alignment: isAside ? .leading : .center)
    } words: {
      title.typeStyle(.rowTitle).foregroundStyle(Color(.foreground))
        .layoutPart(.label, text: title)
      if let description {
        description.typeStyle(.meta).foregroundStyle(.mutedForeground)
          .layoutPart(.note, text: description)
      }
      if let allowance {
        AllowanceCells(allowance: allowance).padding(.top, 4)
      }
    } value: {
      value.typeStyle(.data).foregroundStyle(.mutedForeground)
    }
  }
}

/// Main's `HomeEnergy`: the buddy's Energy now, opening its page.
struct LearnEnergyRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.learnMarkSize) private var markSize

  let energy: Double

  var body: some View {
    Button {
      router.open(.statistics(section: .energy))
    } label: {
      LearnRow(title: Text(StatsSection.energy.title)) {
        EnergyBattery(share: energy / 100).frame(width: markSize)
      } value: {
        Text(verbatim: wholePercent(energy))
      }.disclosureChevron()
    }
    .tint(.primary)
  }
}

/// Main's `MissionsSection`: the day's missions in full, where there's room for them.
private struct LearnMissionsSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @ScaledMetric(relativeTo: .body) private var faceSize = 20.0
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width

  let missions: [StudyMission]
  let busy: StudyMission.Kind?
  let startsEnabled: Bool
  let failed: StudyMission.Kind?
  let open: (StudyMission) -> Void

  var body: some View {
    Section {
      ForEach(missions, id: \.kind) { mission in
        MissionRow(
          mission: mission, buddyName: learner.buddyDisplayName, isBusy: busy == mission.kind,
          failed: failed == mission.kind
        ) {
          open(mission)
        }
        .disabled(
          !startsEnabled && busy != mission.kind && mission.opens?.stop != nil && !mission.isDone)
      }
    } header: {
      HStack(alignment: .firstTextBaseline) {
        Label {
          Text("Missions", tableName: "Home", comment: "Learn's row of the day's missions")
        } icon: {
          BuddyCharacter(
            look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face
          )
          .frame(width: faceSize, height: faceSize)
          .frame(width: markWidth, alignment: .leading)
          .accessibilityHidden(true)
        }
        .labelStyle(.titleAndIcon)
        .rowLabelColumn()
        .sectionTitleStyle()
        .frame(maxWidth: .infinity, alignment: .leading)

        Text("\(missions.count(where: \.isDone)) of \(missions.count)", tableName: "DesignSystem")
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
      .textCase(nil)
    }
  }
}

struct LearnLimitRow: View {
  let allowance: Allowance
  let limit: HelpLimit?
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      LearnRow(title: LearnLimitSheet.title, allowance: allowance) {
        RowSymbol("lock")
      } value: {
        if let when { Text(when) }
      }.disclosureChevron()
    }
    .tint(.primary)
  }

  private var when: String? {
    if let limit {
      return limit.comesBackDay()
    }

    return allowance.leftWords
  }
}

struct LearnLimitSheet: View {
  static let title = Text(
    "Free lessons", tableName: "Subscriptions",
    comment:
      "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
  )

  let allowance: Allowance
  let limit: HelpLimit?
  let subscribe: () -> Void

  var body: some View {
    DetailsSheet(title: Self.title) {
      Section {
        LessonAllowance(allowance: allowance, limit: limit)
          .padding(.vertical, 4)
      }
    } footer: {
      SubscribeButton(action: subscribe)
        .buttonStyle(.mainAction)
    }
  }
}
