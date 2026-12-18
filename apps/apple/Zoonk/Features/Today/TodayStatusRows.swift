import SwiftUI

/// What the learner opened over Today. Kept by the screen above its panes, so folding or unfolding
/// keeps it.
struct TodayDisclosures {
  var limit = false
  var missions = false
  var week = false
  var afterSheet: TodayAfterSheet?
}

enum TodayAfterSheet {
  case mission(StudyMission)
  case onboardingStep(OnboardingMissions.Opens)
  case open(AppRoute)
  case subscribe
}

struct TodayStatusSection<Lead: View>: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(GoalSwitch.self) private var goalSwitch
  @Environment(OnboardingMissionsStore.self) private var onboardingMissions

  let view: TodayView
  @Binding var disclosures: TodayDisclosures
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let uploadDismissed: Bool
  /// Beside the block on a wide screen, the missions and the week are drawn in full.
  var isBeside = false
  let openMission: (StudyMission) -> Void
  /// An onboarding mission's step on the path, started as Today starts its stops.
  let openStop: (StopPlace) -> Void
  @ViewBuilder let lead: Lead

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
        view.allowance?.shown("lessonStart") != nil
        ? .allowance : view.missions.isEmpty ? .week : .missions
      keyboard = first
      voiceOver = first
    }
  }

  @ViewBuilder private var sections: some View {
    PageSection {
      lead

      if let shown = view.allowance?.shown("lessonStart") {
        TodayLimitRow(
          allowance: shown.allowance, limit: shown.limit, isOpen: $disclosures.limit,
          onDismiss: finishSheet
        ) {
          close(\.limit, then: .subscribe)
        }
        .focused($keyboard, equals: .allowance)
        .accessibilityFocused($voiceOver, equals: .allowance)
      }

      if let missions = view.onboardingMissions, !missions.areOver {
        OnboardingMissionsRow(
          missions: missions, isOpen: $disclosures.missions, onDismiss: finishSheet,
          open: { step in
            if let opens = step.opens { close(\.missions, then: .onboardingStep(opens)) }
          },
          skip: { await onboardingMissions.skip($0) },
          restore: { await onboardingMissions.restore($0) }
        )
        .focused($keyboard, equals: .missions)
        .accessibilityFocused($voiceOver, equals: .missions)
      } else if view.dailyMissionsTomorrow {
        DailyMissionsTomorrow()
      } else if !isBeside, !view.missions.isEmpty {
        MissionsRow(
          missions: view.missions, isOpen: $disclosures.missions, busy: mission(busy),
          startsEnabled: busy == nil,
          failed: mission(failed), onDismiss: finishSheet
        ) { mission in
          close(\.missions, then: .mission(mission))
        }
        .focused($keyboard, equals: .missions)
        .accessibilityFocused($voiceOver, equals: .missions)
      }

      if !isBeside {
        WeekRow(week: view.week, isOpen: $disclosures.week, onDismiss: finishSheet) {
          weekSheet
        }
        .focused($keyboard, equals: .week)
        .accessibilityFocused($voiceOver, equals: .week)
      }
    } header: {
      EmptyView()
    }

    if isBeside {
      if view.onboardingMissions == nil, !view.missions.isEmpty {
        TodayMissionsSection(
          missions: view.missions, busy: mission(busy), startsEnabled: busy == nil,
          failed: mission(failed), open: openMission
        )
        .focused($keyboard, equals: .missions)
        .accessibilityFocused($voiceOver, equals: .missions)
      }

      WeekSection(week: view.week, isOpen: $disclosures.week, onDismiss: finishSheet) {
        weekSheet
      }
      .focused($keyboard, equals: .week)
      .accessibilityFocused($voiceOver, equals: .week)
    }
  }

  private var weekSheet: some View {
    TodayWeekSheet(week: view.week) {
      close(\.week, then: .open(.logbook))
    }
  }

  private func mission(_ tap: TodayGoalView.Tap?) -> StudyMission.Kind? {
    if case .mission(let kind) = tap { kind } else { nil }
  }

  private func close(_ sheet: WritableKeyPath<TodayDisclosures, Bool>, then: TodayAfterSheet) {
    disclosures.afterSheet = then
    disclosures[keyPath: sheet] = false
  }

  private func finishSheet() {
    guard let after = disclosures.afterSheet else {
      return
    }

    disclosures.afterSheet = nil

    switch after {
    case .mission(let mission):
      openMission(mission)
    case .onboardingStep(let opens):
      if let stop = opens.stop {
        openStop(stop)
      } else {
        router.open(opens, learner: learner, goalSwitch: goalSwitch)
      }
    case .open(let route):
      router.open(route)
    case .subscribe:
      router.present(.subscription)
    }
  }
}

/// Main's `MissionsSection`: the day's missions in full, where there's room for them.
private struct TodayMissionsSection: View {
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
          Text("Missions", tableName: "Today", comment: "Today's row of the day's missions")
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

private struct TodayLimitRow: View {
  let allowance: Allowance
  let limit: HelpLimit?
  @Binding var isOpen: Bool
  let onDismiss: () -> Void
  let subscribe: () -> Void

  var body: some View {
    let title = Text(
      "Free lessons", tableName: "Subscriptions",
      comment:
        "On a row that shows something the learner uses ran out: what it is, in a word or two, beside the day more comes back."
    )

    SheetRow(title: title, isOpen: $isOpen, onDismiss: onDismiss) {
      Image(systemName: "lock")
    } trailing: {
      HStack(spacing: 12) {
        AllowanceCells(allowance: allowance)

        if let when {
          Text(when)
        }
      }
    } content: {
      Section {
        LessonAllowance(allowance: allowance, limit: limit)
          .padding(.vertical, 4)
      }
    } footer: {
      SubscribeButton(action: subscribe)
        .buttonStyle(.mainAction)
    }
  }

  private var when: String? {
    if let limit {
      return limit.comesBackDay()
    }

    return String(
      localized: "\(allowance.left) left", table: "Today", locale: .appLanguage,
      comment:
        "On Today's row of free lessons, beside their cells: how many are left, as in “2 left”.")
  }
}

private struct TodayWeekSheet: View {
  let week: StudiedWeek
  let openSummary: () -> Void

  var body: some View {
    Section {
      ForEach(week.days, id: \.date) { day in
        WeekDayRow(day: day, isToday: day.date == week.today)
      }
    }

    Section {
      Button(action: openSummary) {
        ListRow(Text("Weekly summary", tableName: "Today", comment: "Opens the week's summary")) {
          Image(systemName: "book.pages")
        } trailing: {
          EmptyView()
        }
        .disclosureChevron()
      }
      .tint(.primary)
    }
  }
}

private struct WeekDayRow: View {
  let day: StudiedWeek.Day
  let isToday: Bool

  @ScaledMetric(relativeTo: .body) private var ringSize = 16.0

  var body: some View {
    let weekday = Text(verbatim: PlanDate.weekdayName(day.date).labelCased())
    let isQuiet = !day.studied && !isToday

    RowLayout(valuePart: time.map { .text(Text(verbatim: $0)) } ?? .inferred) {
      StudiedDayRing(studied: day.studied, isToday: isToday, size: ringSize, isKey: true)
    } words: {
      weekday
        .layoutPart(.label, text: weekday)
        .typeStyle(.rowTitle.weight(isQuiet ? .regular : .medium))
        .foregroundStyle(isQuiet ? Color.mutedForeground : Color(.foreground))
    } value: {
      if let time {
        Text(verbatim: time)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(StudiedDayRing.status(studied: day.studied, isToday: isToday))
  }

  /// Whole minutes, so a day with any time never reads as none.
  private var time: String? {
    day.seconds.flatMap { seconds in
      seconds > 0 ? studyDuration(minutes: Int((Double(seconds) / 60).rounded(.up))) : nil
    }
  }
}
