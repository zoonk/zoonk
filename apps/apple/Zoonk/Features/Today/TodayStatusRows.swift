import SwiftUI

/// Main's `TodayStatusRows`: where the learner stands, as rows. The day's summary once it's done,
/// the limit that changes the day, the missions and the week.
struct TodayStatusSection: View {
  @Environment(AppRouter.self) private var router

  let view: TodayView
  @Binding var disclosures: TodayDisclosures
  let busy: TodayDayView.Tap?
  let failed: TodayDayView.Tap?
  let openMission: (StudyBlock) -> Void

  var body: some View {
    Section {
      if view.session.state == .done, let sessionID = view.session.id {
        Button {
          router.open(.sessionSummary(sessionId: sessionID))
        } label: {
          ListRow(Text("Today's summary", tableName: "Today", comment: "Opens today's summary")) {
            Image(systemName: "chart.bar")
          } trailing: {
            EmptyView()
          }
          .disclosureChevron()
        }
        .tint(.primary)
      }

      if let shown = view.allowance?.shown("lessonStart") {
        TodayLimitRow(
          allowance: shown.allowance, limit: shown.limit, isOpen: $disclosures.limit,
          onDismiss: finishSheet
        ) {
          close(\.limit, then: .subscribe)
        }
      }

      if !view.session.missions.isEmpty {
        TodayMissionsRow(
          view: view, isOpen: $disclosures.missions, busy: busy, failed: failed,
          onDismiss: finishSheet
        ) { mission in
          close(\.missions, then: .mission(mission))
        }
      }

      if let standing = view.standing {
        StandingRow(
          standing: standing.kind, title: standing.title, days: view.session.week.days,
          localDate: view.weekDate, markedDate: view.weeklyActivities?.first?.date,
          isOpen: $disclosures.week, onDismiss: finishSheet
        ) {
          TodayWeekSheet(view: view) { route in
            close(\.week, then: .open(route))
          }
        }
      }
    }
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
      go(mission)
    case .open(let route):
      router.open(route)
    case .subscribe:
      router.present(.subscription)
    }
  }

  /// A place of its own saves the day itself on its first answer (core's `saveDayBeforeActivity`).
  private func go(_ mission: StudyMission) {
    guard let opens = mission.opens else {
      return
    }

    switch opens.kind {
    case "block":
      if let block = view.session.blocks.first(where: { mission.opens($0) }) {
        openMission(block)
      }
    case "pronunciation":
      router.open(.pronunciation(goalId: view.goal.id))
    case "call":
      if let chapterID = opens.chapterId {
        router.open(.languageUnit(chapterId: chapterID))
      }
    case "buddy":
      router.select(.buddy)
    case "mockChooser":
      router.open(.mockChooser)
    case "areaPractice":
      if let areaID = opens.areaId {
        router.open(.chapter(chapterId: areaID))
      }
    default:
      router.select(.plan)
    }
  }
}

/// The free lessons, from three left: cells, what's left or the day more come back. Its sheet
/// draws them big, with Subscribe in its bar.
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

/// Main's `LessonAllowance`: the free lessons drawn where a learner plans around them, what's left
/// of how many as the figure, when more come back beside it, and a cell for each lesson.
struct LessonAllowance: View {
  let allowance: Allowance
  /// The refusal once they're used up, which says when more come back.
  let limit: HelpLimit?

  var body: some View {
    AllowanceReadout(
      allowance: allowance,
      left: AttributedString(
        localized: "**\(allowance.left)** of \(allowance.total) left", table: "Subscriptions"),
      back: limit?.comesBackReadout())
  }
}

/// The day's missions behind Today's row: the buddy wearing them as a ring beside what doing them
/// all earns, then one row per mission, done ones checked.
private struct TodayMissionsRow: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let view: TodayView
  @Binding var isOpen: Bool
  let busy: TodayDayView.Tap?
  let failed: TodayDayView.Tap?
  let onDismiss: () -> Void
  /// Closes the sheet, then opens what the mission does.
  let go: (StudyMission) -> Void

  private var missions: [StudyMission] { view.session.missions }
  private var won: Bool { view.session.fullMeal.earned && missions.allSatisfy(\.isDone) }

  var body: some View {
    SheetRow(
      title: won
        ? Text("Missions done", tableName: "Today", comment: "Today's missions are done")
        : Text("Missions", tableName: "Today", comment: "Today's row of the day's missions"),
      isOpen: $isOpen, onDismiss: onDismiss
    ) {
      MissionsFace(missions: missions, size: 20)
    } trailing: {
      BrainPowerAmount(points: view.session.fullMeal.bonus, earned: won)
        .accessibilityHidden(true)
    } content: {
      Section {
        HStack(spacing: 16) {
          MissionsFace(missions: missions, size: 56)

          VStack(alignment: .leading, spacing: 0) {
            Text(view.session.fullMeal.bonus, format: .number.sign(strategy: .always()))
              .typeStyle(.momentReadout)
              .foregroundStyle(.brainText)

            Text(
              "Brain Power", tableName: "Session", comment: "Beside the Brain Power a task earned"
            )
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.mutedForeground)
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          won
            ? Text(
              "\(view.session.fullMeal.bonus) Brain Power earned for today's missions",
              tableName: "Today", comment: "The missions' bonus, earned")
            : Text(
              "\(view.session.fullMeal.bonus) Brain Power for finishing them", tableName: "Today",
              comment: "The missions' reward"))
      }
      .listRowBackground(Color.clear)

      Section {
        ForEach(Array(missions.enumerated()), id: \.offset) { _, mission in
          let block = view.session.blocks.first { mission.opens($0) }
          let tap = block.map { TodayDayView.Tap.mission($0.position) }

          MissionRow(
            mission: mission, buddyName: learner.buddyDisplayName,
            weeklyCall: view.weeklyActivities?.contains { $0.activity == .conversation } ?? false,
            isBusy: tap != nil && busy == tap, failed: tap != nil && failed == tap
          ) {
            go(mission)
          }
          .disabled(busy != nil && busy != tap)
        }
      }
    }
  }
}

/// Main's `MissionsFace`: the buddy's face wearing the day's missions as a ring, as the tab bar
/// draws it.
struct MissionsFace: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let missions: [StudyMission]
  let size: CGFloat

  var body: some View {
    MissionsRing(
      done: missions.count(where: \.isDone), total: missions.count, lineWidth: size / 10
    ) {
      BuddyCharacter(
        look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face)
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

/// Where the learner stands this week, behind Today's standing row: the week as rings, then the
/// time a day, the week's Trickster, mock or conversation, and the week's summary.
private struct TodayWeekSheet: View {
  let view: TodayView
  /// Closes the sheet, then opens the route over Today.
  let open: (AppRoute) -> Void

  @State private var adjustsTime = false

  var body: some View {
    let week = view.session.week
    let localDate = view.weekDate
    let weeklies = view.weeklyActivities ?? []

    Section {
      WeekDaysRow(target: 44) {
        ForEach(week.days, id: \.date) { day in
          WeekDayMark(
            day: day, localDate: localDate,
            weekly: weeklies.first { $0.date == day.date },
            isExam: view.goal.kind == .exam)
        }
      }
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
      .padding(.vertical, 4)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text("This week", tableName: "Today", comment: "The week's header"))

      if week.days.contains(where: { $0.isMissed(on: localDate) }) {
        MissedDayKey()
      }
    }
    .listRowBackground(Color.clear)

    Section {
      Button {
        adjustsTime = true
      } label: {
        ListRow(
          Text(
            "Time a day", tableName: "Today",
            comment: "Row of the week's sheet: the plan's time a day")
        ) {
          Image(systemName: "clock")
        } trailing: {
          if view.session.minutes.dailyGoal > 0 {
            Text(studyDuration(minutes: view.session.minutes.dailyGoal))
          }
        }
        .disclosureChevron()
      }
      .tint(.primary)

      ForEach(
        weeklies.filter { weekly in week.days.contains { $0.date == weekly.date } }, id: \.activity
      ) { weekly in
        WeeklyRow(weekly: weekly, open: open)
      }

      Button {
        open(.logbook)
      } label: {
        ListRow(Text("Weekly summary", tableName: "Today", comment: "Opens the week's summary")) {
          Image(systemName: "book.pages")
        } trailing: {
          EmptyView()
        }
        .disclosureChevron()
      }
      .tint(.primary)
    }
    .sheet(isPresented: $adjustsTime) {
      TodayAdjustPlanSheet(goalID: view.goal.id, section: .time)
        .zoonkSheet()
    }
  }
}

/// Main's key under the week: the one day drawing a reader can't guess, a missed study day.
private struct MissedDayKey: View {
  var body: some View {
    HStack(spacing: 6) {
      GoalRing(share: 0, track: .missed, size: 14) {}
        .accessibilityHidden(true)

      Text("Not studied", tableName: "Today", comment: "Under the week: what a dashed ring means")
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .rowSeparatorHiddenBelow()
  }
}

/// Main's `WeeklyRow`: the week's Trickster, conversation or mock exam, its day and what it asks.
/// A mock the learner's plan doesn't include leaves its day to a full review of every topic.
private struct WeeklyRow: View {
  let weekly: TodayView.WeeklyActivity
  let open: (AppRoute) -> Void

  var body: some View {
    if weekly.isFullReview {
      ListRow(
        Text("Review", tableName: "Today", comment: "A review block"),
        descriptionFacts: [
          weekday,
          String(
            localized: "every topic", table: "Today",
            comment: "What a full review covers, after its weekday"),
        ]
      ) {
        KindDot(kind: .review)
      } trailing: {
        EmptyView()
      }
    } else if let planItemID = weekly.planItemId {
      Button {
        open(.challenge(planItemId: planItemID))
      } label: {
        row
          .disclosureChevron()
      }
      .tint(.primary)
    } else {
      row
    }
  }

  private var row: some View {
    ListRow(Text(weekly.name), descriptionFacts: facts) {
      WeeklyMark(weekly: weekly)
    } trailing: {
      EmptyView()
    }
  }

  private var weekday: String {
    weekly.date.map { PlanDate.weekdayName($0).labelCased() } ?? ""
  }

  private var facts: [String] {
    var parts = [weekday]

    if let questions = weekly.questions, questions > 0 {
      parts.append(
        String(
          localized: "\(questions) questions", table: "Today", locale: .appLanguage,
          comment: "How many questions the week's challenge asks"))
    }

    if let minutes = weekly.timeLimitMinutes {
      parts.append(studyDuration(minutes: minutes))
    }

    return parts
  }
}

/// The Trickster wears his own face; a mock or a conversation its kind's mark.
struct WeeklyMark: View {
  let weekly: TodayView.WeeklyActivity

  var body: some View {
    switch weekly.activity {
    case .trickster, .unrecognized:
      Image(systemName: "circle.fill")
        .hidden()
        .overlay {
          TricksterCharacter(faceOnly: true)
        }
        .accessibilityHidden(true)
    case .conversation:
      KindMark(kind: .conversation)
    case .mockExam:
      KindMark(kind: .mock)
    }
  }
}

private struct WeekDayMark: View {
  let day: StudyWeek.Day
  let localDate: String
  /// The week's item, when it falls on this day.
  let weekly: TodayView.WeeklyActivity?
  let isExam: Bool

  @ScaledMetric(relativeTo: .title3) private var ringSize = 26.0
  @State private var isShown = false

  var body: some View {
    let weekday = PlanDate.weekdayName(day.date)

    Button {
      isShown = true
    } label: {
      VStack(spacing: 4) {
        WeekDayRing(day: day, localDate: localDate, size: ringSize) {
          if let weekly, day.share == 0 {
            if weekly.isFullReview {
              KindMark(kind: .review)
            } else {
              WeeklyMark(weekly: weekly)
            }
          }
        }
        .frame(width: ringSize, height: ringSize)
        .layoutAnchor("week-ring")

        Text(PlanDate.weekdayLetter(day.date))
          .typeStyle(.small.weight(day.isToday ? .bold : .regular))
          .foregroundStyle(day.isToday ? Color(.foreground) : .mutedForeground)
      }
      // The whole day is the target, so its tap reaches past the ring.
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .weekDayMark(width: ringSize)
    .accessibilityLabel(label(weekday: weekday))
    .popover(isPresented: $isShown, arrowEdge: .top) {
      TodayFactsPopover(
        title: weekday.labelCased(), facts: time.map { [.init(text: $0)] },
        factsStyle: Color(.foreground),
        note: note,
        challenge: weeklyLine)
    }
  }

  /// Main's `useDayTime`.
  private var time: String? {
    if day.minutes > 0 {
      return day.goalMinutes > 0
        ? String(
          localized:
            "\(studyDuration(minutes: day.minutes)) of \(studyDuration(minutes: day.goalMinutes)) studied",
          table: "Today", comment: "A day's time studied of the time its plan gave it")
        : String(
          localized: "\(studyDuration(minutes: day.minutes)) studied", table: "Today",
          comment: "Time studied on a day; the argument is a duration like '23 min'")
    }

    return day.goalMinutes > 0
      ? String(
        localized: "\(studyDuration(minutes: day.goalMinutes)) planned", table: "Today",
        comment: "The time a day's plan gives it, on a day not studied yet")
      : nil
  }

  private var weeklyLine: (kind: LearnKind, name: String)? {
    guard let weekly else {
      return nil
    }

    return (weekly.learnKind, weekly.dayName.labelCased())
  }

  /// Main's `useDayNote`: the day's status, unless its time already says it.
  private var note: String? {
    let saidByTime =
      !day.hitGoal
      && (day.minutes > 0
        || (day.goalMinutes > 0 && day.kind == "study" && !day.isMissed(on: localDate)))
    return saidByTime ? nil : status.labelCased()
  }

  private func label(weekday: String) -> Text {
    guard let weekly else {
      return Text(
        "\(weekday): \(status)", tableName: "Today",
        comment: "A day of the week, then how it went or the challenge it holds")
    }

    return day.date > localDate
      ? Text(
        "\(weekday): \(weekly.dayName)", tableName: "Today",
        comment: "A day of the week, then how it went or the challenge it holds")
      : Text(
        "\(weekday): \(weekly.dayName), \(status)", tableName: "Today",
        comment: "A day of the week, the challenge it holds, such as a mock exam, and how it went")
  }

  private var status: String {
    day.status(on: localDate, isExam: isExam)
  }
}

extension TodayView.WeeklyActivity {
  /// A mock the learner's plan doesn't include leaves its day to a full review of every topic.
  var isFullReview: Bool {
    activity == .mockExam && requiresPlus
  }

  var learnKind: LearnKind {
    if isFullReview {
      return .review
    }

    switch activity {
    case .mockExam: return .mock
    case .conversation: return .conversation
    case .trickster, .unrecognized: return .challenge
    }
  }

  /// Main's `useWeeklyName`: the week's item, named by what the learner does.
  var name: String {
    switch activity {
    case .mockExam:
      String(localized: "Mock exam", table: "Today", comment: "The week's mock")
    case .conversation:
      String(localized: "Conversation", table: "Today", comment: "The week's conversation")
    case .trickster, .unrecognized:
      String(
        localized: "The Trickster", table: "Today",
        comment: "The week's challenge, named after its character")
    }
  }

  /// Main's `useWeeklyDayName`: the week's item in a day's spoken label.
  var dayName: String {
    if isFullReview {
      return String(
        localized: "review", table: "Today",
        comment: "A day's challenge in a spoken day label: a review of every topic")
    }

    switch activity {
    case .mockExam:
      return String(
        localized: "mock exam", table: "Today", comment: "A day's challenge in a spoken day label")
    case .conversation:
      return String(
        localized: "conversation", table: "Today",
        comment: "A day's challenge in a spoken day label: the week's conversation")
    case .trickster, .unrecognized:
      return String(
        localized: "the Trickster", table: "Today",
        comment: "A day's challenge in a spoken day label: the week's fight with the Trickster")
    }
  }
}

extension TodayView {
  /// Main's `useWeekDate`: the week marks the current day even while a lesson carries the previous
  /// day's session.
  var weekDate: String {
    session.week.days.first(where: \.isToday)?.date ?? session.localDate
  }

  /// Main's `useStanding`: where the learner stands, as the standing row's mark and words. Behind
  /// says no count: after a break the plan has absorbed it, and a number would read as a debt.
  var standing: (kind: Standing, title: String)? {
    let days = session.week.days

    if let index = days.firstIndex(where: \.isToday), index > 0,
      days[..<index].allSatisfy({ $0.kind == "beforeStart" })
    {
      return (
        .first,
        String(
          localized: "Day 1", table: "Today", comment: "The standing row on the plan's first day")
      )
    }

    guard let status = progress?.status, let kind = GoalPlan.Status.Kind(rawValue: status.kind)
    else {
      return days.isEmpty
        ? nil
        : (.onTrack, String(localized: "This week", table: "Today", comment: "The week's header"))
    }

    let text = planStatusText(
      GoalPlan.Status(
        challenges: status.challenges, days: status.days, extraMinutesPerDay: nil, kind: kind,
        lessons: status.lessons),
      isPaused: false)

    switch kind {
    case .ahead:
      return (.ahead, text)
    case .behind:
      return (
        .behind,
        String(
          localized: "Behind", table: "Today",
          comment: "The standing row when the learner is behind the plan")
      )
    case .needsAdjusting, .pastDate:
      return (.behind, text)
    case .challengesLeft, .finished, .onTrack:
      return (.onTrack, text)
    }
  }
}
