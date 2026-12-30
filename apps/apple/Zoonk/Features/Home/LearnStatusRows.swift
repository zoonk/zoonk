import SwiftUI

/// The sheets Learn's rows open. Learn presents them from above its panes: a resize or a fold draws
/// the rows again, and a sheet one of them presented closes with it.
enum LearnSheet: Identifiable {
  case examChoice
  case examMoment
  case focusTest
  case limit
  case page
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

struct LearnStatusSection<Lead: View, Quiet: View>: View {
  let view: LearnView
  let busy: LearnGoalView.Tap?
  let failed: LearnGoalView.Tap?
  let uploadDismissed: Bool
  /// Beside the block on a wide screen, the missions and the week are drawn in full.
  var isBeside = false
  let open: (LearnSheet) -> Void
  let openMission: (StudyMission) -> Void
  @ViewBuilder let lead: Lead
  @ViewBuilder let quiet: Quiet

  private enum Row { case allowance, missions, week }
  @Environment(\.isCoveredByTask) private var isCovered
  @FocusState private var keyboard: Row?
  @AccessibilityFocusState private var voiceOver: Row?

  var body: some View {
    Group {
      sections
    }
    .onChange(of: uploadDismissed) { _, dismissed in
      guard dismissed, !isCovered else { return }
      let first: Row =
        view.notice == .allowance ? .allowance : .missions
      keyboard = first
      voiceOver = first
    }
  }

  @ViewBuilder private var sections: some View {
    Section {
      lead

      if let missions = view.onboardingMissions, !missions.areOver {
        OnboardingMissionsRow(missions: missions) { open(.missions) }
          .focused($keyboard, equals: .missions)
          .accessibilityFocused($voiceOver, equals: .missions)
      } else if view.dailyMissionsTomorrow {
        DailyMissionsTomorrow()
      } else if !isBeside, !view.missions.isEmpty {
        MissionsRow(missions: view.missions) { open(.missions) }
          .focused($keyboard, equals: .missions)
          .accessibilityFocused($voiceOver, equals: .missions)
      }

      if let shown = view.allowance?.shown(.lessonStart), view.notice == .allowance {
        LearnLimitRow(allowance: shown.allowance, limit: shown.limit) { open(.limit) }
          .focused($keyboard, equals: .allowance)
          .accessibilityFocused($voiceOver, equals: .allowance)
      } else {
        quiet
      }
    }
    .sectionSpacing(12)
    .sectionTopSeparator()

    if isBeside {
      if view.onboardingMissions == nil, !view.missions.isEmpty {
        LearnMissionsSection(
          missions: view.missions, busy: mission(busy), startsEnabled: busy == nil,
          failed: mission(failed), open: openMission
        )
        .focused($keyboard, equals: .missions)
        .accessibilityFocused($voiceOver, equals: .missions)
      }

      WeekSection(week: view.week) { open(.week) }
        .focused($keyboard, equals: .week)
        .accessibilityFocused($voiceOver, equals: .week)
    }
  }

  private func mission(_ tap: LearnGoalView.Tap?) -> StudyMission.Kind? {
    if case .mission(let kind) = tap { kind } else { nil }
  }
}

/// Main's `MissionsSection`: the day's missions in full, where there's room for them.
private struct LearnMissionsSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @ScaledMetric(relativeTo: .body) private var faceSize = 20.0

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
          .accessibilityHidden(true)
        }
        .labelStyle(.titleAndIcon)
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

private struct LearnLimitRow: View {
  let allowance: Allowance
  let limit: HelpLimit?
  let open: () -> Void

  var body: some View {
    SheetRow(title: LearnLimitSheet.title, open: open) {
      Image(systemName: "lock")
    } trailing: {
      HStack(spacing: 12) {
        AllowanceCells(allowance: allowance)

        if let when {
          Text(when)
        }
      }
    }
  }

  private var when: String? {
    if let limit {
      return limit.comesBackDay()
    }

    return String(
      localized: "\(allowance.left) left", table: "Home", locale: .appLanguage,
      comment:
        "On Learn's row of free lessons, beside their cells: how many are left, as in “2 left”.")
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
