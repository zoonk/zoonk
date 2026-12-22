import SwiftUI

/// The sheets Today's rows open. Today presents them from above its panes: a resize or a fold draws
/// the rows again, and a sheet one of them presented closes with it.
enum TodaySheet: Identifiable {
  case examChoice
  case examMoment
  case focusTest
  case limit
  case missions
  case upload
  case week

  var id: Self { self }
}

/// What a sheet's row leads to, once the sheet is down.
enum TodayAfterSheet {
  case mission(StudyMission)
  case onboardingStep(OnboardingMissions.Opens)
  case open(AppRoute)
  case subscribe
}

struct TodayStatusSection<Lead: View>: View {
  let view: TodayView
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let uploadDismissed: Bool
  /// Beside the block on a wide screen, the missions and the week are drawn in full.
  var isBeside = false
  let open: (TodaySheet) -> Void
  let openMission: (StudyMission) -> Void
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
        TodayLimitRow(allowance: shown.allowance, limit: shown.limit) { open(.limit) }
          .focused($keyboard, equals: .allowance)
          .accessibilityFocused($voiceOver, equals: .allowance)
      }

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

      if !isBeside {
        WeekRow(week: view.week) { open(.week) }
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

      WeekSection(week: view.week) { open(.week) }
        .focused($keyboard, equals: .week)
        .accessibilityFocused($voiceOver, equals: .week)
    }
  }

  private func mission(_ tap: TodayGoalView.Tap?) -> StudyMission.Kind? {
    if case .mission(let kind) = tap { kind } else { nil }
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
  let open: () -> Void

  var body: some View {
    SheetRow(title: TodayLimitSheet.title, open: open) {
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
      localized: "\(allowance.left) left", table: "Today", locale: .appLanguage,
      comment:
        "On Today's row of free lessons, beside their cells: how many are left, as in “2 left”.")
  }
}

struct TodayLimitSheet: View {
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

struct TodayWeekSheet: View {
  let week: StudiedWeek
  let openSummary: () -> Void

  var body: some View {
    DetailsSheet(title: Text(week.title)) {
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
