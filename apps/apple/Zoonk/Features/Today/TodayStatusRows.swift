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
  case open(AppRoute)
  case subscribe
}

struct TodayStatusSection: View {
  @Environment(AppRouter.self) private var router

  let view: TodayView
  @Binding var disclosures: TodayDisclosures
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let uploadDismissed: Bool
  let openMission: (StudyMission) -> Void

  private enum Row { case allowance, missions, week }
  @Environment(\.isCoveredByTask) private var isCovered
  @FocusState private var keyboard: Row?
  @AccessibilityFocusState private var voiceOver: Row?

  var body: some View {
    PageSection {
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

      if !view.missions.isEmpty {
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

      WeekRow(week: view.week, isOpen: $disclosures.week, onDismiss: finishSheet) {
        TodayWeekSheet(week: view.week) {
          close(\.week, then: .open(.logbook))
        }
      }
      .focused($keyboard, equals: .week)
      .accessibilityFocused($voiceOver, equals: .week)
    } header: {
      SectionTitle(
        Text("Your progress", tableName: "Plan", comment: "Title of the goal progress sheet"))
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
    case .open(let route):
      router.open(route)
    case .subscribe:
      router.present(.subscription)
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
    .accessibilityValue(
      day.studied
        ? Text("Studied", tableName: "Session", comment: "[day-status] A day studied this week")
        : Text(verbatim: ""))
  }

  /// Whole minutes, so a day with any time never reads as none.
  private var time: String? {
    day.seconds.flatMap { seconds in
      seconds > 0 ? studyDuration(minutes: Int((Double(seconds) / 60).rounded(.up))) : nil
    }
  }
}
