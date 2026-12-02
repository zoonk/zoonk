import SwiftUI

/// Main's `DayEnd`, in Up next's place after the day's last task: Done for today, the goal's number
/// when today raised it, then Tomorrow with the reminder. The last screen there is owns Finish. A
/// first visit plays each screen once, as Continue opens it, and reports it; going back, or any
/// later visit, shows it still and silent.
struct DayEnd: View {
  @Environment(AppRouter.self) private var router
  @Environment(SettingsStore.self) private var settings

  let summary: SessionSummary
  let goalKind: LearnerGoal.Kind?
  let firstVisit: Bool
  @Binding var reminderOffer: ReminderOfferState?

  @State private var position = 0
  @State private var arrives = true
  @State private var furthest = 0
  @State private var opened = false

  private enum Screen: String {
    case dayDone, dayGoal, dayTomorrow
  }

  private var rise: GoalRise? { GoalRise(summary: summary, goalKind: goalKind) }

  private var screens: [Screen] {
    var screens: [Screen] = [.dayDone]

    if rise != nil {
      screens.append(.dayGoal)
    }

    if summary.tomorrow != nil || reminderOffer != nil {
      screens.append(.dayTomorrow)
    }

    return screens
  }

  var body: some View {
    let screens = screens
    let index = min(position, screens.count - 1)
    let screen = screens[index]
    let isLast = index == screens.count - 1
    let plays = firstVisit && arrives

    PracticeTaskLayout(isResult: true, centersContent: screen != .dayTomorrow) {
      Group {
        switch screen {
        case .dayDone:
          DoneForToday(summary: summary, isExam: goalKind == .exam, arrives: plays)
        case .dayGoal:
          if let rise {
            GoalNumber(rise: rise)
          }
        case .dayTomorrow:
          Tomorrow(title: summary.tomorrow?.title, reminderOffer: $reminderOffer)
        }
      }
      .environment(\.celebrates, plays)
      .id(screen)
    } actions: {
      PracticeActionRow {
        StepBackButton(
          label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen")
        ) {
          go(to: index - 1)
        }
        .disabled(index == 0)

        if isLast, summary.mistakesSaved > 0 {
          PracticeSecondaryButton(
            title: LocalizedStringResource(
              "See mistakes", table: "Session", comment: "Opens the mistakes notebook"),
            icon: nil
          ) {
            router.open(.mistakes)
          }
        }

        if isLast {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Finish", table: "Session", comment: "Closes the summary")
          ) {
            router.dismissTask()
          }
        } else {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Continue", table: "Session", comment: "Moves to the story's next screen")
          ) {
            go(to: index + 1)
          }
        }
      }
      .id(screen)
    }
    .taskProgressBar(screens.count > 1 ? StepDots(current: index, total: screens.count) : nil)
    .onChange(of: index) {
      AccessibilityNotification.ScreenChanged().post()
    }
    .task {
      guard firstVisit, !opened else { return }
      opened = true
      report(0)
      Sounds.shared.play(.day, silent: !(settings.preferences.value?.soundsEnabled ?? true))
    }
  }

  private func go(to next: Int) {
    let fresh = firstVisit && next > furthest

    if fresh {
      furthest = next
      report(next)
    }

    arrives = fresh
    position = next
  }

  private func report(_ shown: Int) {
    let screens = screens

    UsageAnalytics.track(
      .storyScreenShown(
        length: screens.count, position: shown + 1,
        screen: screens[min(shown, screens.count - 1)].rawValue))
  }
}

/// Main's "Done for now", one screen: the day's line with what's left, how long is left as its
/// label, and what today added so far. Continue goes on with the day; Finish is the quiet one.
struct DayStopped: View {
  @Environment(AppRouter.self) private var router

  let summary: SessionSummary
  /// Nil while the session's read is on its way.
  let day: StudyDay?
  let isBusy: Bool
  let failed: Bool
  let keepGoing: ((StudyBlock) -> Void)?

  var body: some View {
    PracticeTaskLayout(
      isResult: true,
      note: failed
        ? BarNote(
          LocalizedStringResource(
            "We couldn't open the next step. Try again.", table: "Session",
            comment: "Going on with a stopped day failed"))
        : nil
    ) {
      VStack(alignment: .leading, spacing: 24) {
        if let day {
          DayLine(day: day)
            .frame(minHeight: 120)
        }

        VStack(alignment: .leading, spacing: 8) {
          if let left = day?.minutes.left, left > 0 {
            Text(
              "\(studyDuration(minutes: left)) left", tableName: "Session",
              comment: "Over \"Done for now\": the day's study time still left"
            )
            .typeStyle(.meta)
            .monospacedDigit()
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, alignment: .trailing)
          }

          Text("Done for now", tableName: "Session", comment: "Summary after stopping")
            .typeStyle(.heroTitle)
            .accessibilityAddTraits(.isHeader)
        }

        HStack(alignment: .top, spacing: 32) {
          DayReadouts(summary: summary)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    } actions: {
      PracticeActionRow {
        PracticeSecondaryButton(
          title: LocalizedStringResource("Finish", table: "Session", comment: "Closes the summary"),
          icon: nil, isDisabled: isBusy
        ) {
          router.dismissTask()
        }

        if let next = day?.nextBlock, let keepGoing {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Continue", table: "Session", comment: "Goes on with today's list after stopping"),
            isBusy: isBusy
          ) {
            keepGoing(next)
          }
        }
      }
    }
    .task {
      UsageAnalytics.track(.storyScreenShown(length: 1, position: 1, screen: "dayStopped"))
    }
  }
}

/// The day so far as a line of stops, the next one large: Up next's, and Done for now's.
struct DayLine: View {
  let day: StudyDay
  var next: StudyBlock?
  var state = StopsLine.NextState.ready
  var arrives = false

  var body: some View {
    let shown = day.blocks.filter { $0.status != .skipped }
    let done = shown.filter { $0.status == .completed }.count
    let next = next ?? day.nextBlock

    StopsLine(
      stops: shown.map { StopsLine.Stop(done: $0.status == .completed, kind: $0.learnKind) },
      next: shown.firstIndex { $0.position == next?.position } ?? -1,
      state: state,
      label: Text(
        "\(done) of \(shown.count) done today", tableName: "Session",
        comment: "Spoken: the day's line of stops, how many are done of all"),
      arrives: arrives)
  }
}

/// How long the learner studied today and the Brain Power it earned.
private struct DayReadouts: View {
  let summary: SessionSummary

  var body: some View {
    StageTimeReadout(
      minutes: summary.minutes,
      label: Text(
        "studied", tableName: "Session",
        comment: "Under a duration such as \"14 min\": how long the learner studied today."))

    StageBrainPower(points: summary.brainPower)
  }
}

private struct DoneForToday: View {
  let summary: SessionSummary
  let isExam: Bool
  let arrives: Bool

  var body: some View {
    DuelStage(title: Text("Done for today", tableName: "Session", comment: "The day's end")) {
      DayWeek(days: summary.week.days, isExam: isExam, arrives: arrives)
    } readouts: {
      StageReadouts {
        DayReadouts(summary: summary)
      }
    }
  }
}

/// Main's `StageWeek`: seven rings across the column, today's the large filled one once its list
/// is done, settling in once.
private struct DayWeek: View {
  let days: [StudyWeek.Day]
  let isExam: Bool
  let arrives: Bool

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var settled = false

  private let todaySize: CGFloat = 56
  private let daySize: CGFloat = 36

  var body: some View {
    let localDate = days.first(where: \.isToday)?.date ?? days.last?.date ?? ""

    WeekDaysRow {
      ForEach(days, id: \.date) { day in
        VStack(spacing: 8) {
          ring(day, localDate: localDate)
            .frame(height: todaySize)

          Text(PlanDate.weekdayLetter(day.date))
            .typeStyle(.small.weight(day.isToday ? .bold : .regular))
            .foregroundStyle(day.isToday ? Color(.foreground) : .mutedForeground)
        }
        .weekDayMark(width: todaySize)
        .accessibilityElement()
        .accessibilityLabel(
          Text(
            verbatim:
              "\(PlanDate.weekdayName(day.date)): \(day.status(on: localDate, isExam: isExam))"))
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .task {
      guard arrives, !reduceMotion, !settled else { return }

      withAnimation(.spring(duration: 0.5, bounce: 0.3).delay(.beat)) {
        settled = true
      }
    }
  }

  @ViewBuilder
  private func ring(_ day: StudyWeek.Day, localDate: String) -> some View {
    if day.isToday && day.hitGoal {
      Image(systemName: "checkmark")
        .font(.system(size: 26, weight: .semibold))
        .foregroundStyle(Color(.systemBackground))
        .frame(width: todaySize, height: todaySize)
        .background(.success, in: .circle)
        .background {
          Circle().fill(Color.success.opacity(0.18)).padding(-7)
        }
        .scaleEffect(arrives && !reduceMotion && !settled ? 0.6 : 1)
        .opacity(arrives && !reduceMotion && !settled ? 0 : 1)
    } else {
      WeekDayRing(day: day, localDate: localDate, size: day.isToday ? todaySize : daySize)
    }
  }
}

/// Main's `useGoalRise`: the goal's own number, when today moved it up and both ends can be
/// compared. A language goal has none.
struct GoalRise {
  let before: Double
  let gained: Double
  let points: Int
  let isExam: Bool

  init?(summary: SessionSummary, goalKind: LearnerGoal.Kind?) {
    guard goalKind != .language else { return nil }

    let share = goalKind == .exam ? summary.preparation : summary.progress

    guard let after = share.after, let before = share.before else { return nil }

    let points = Int((after * 100).rounded()) - Int((before * 100).rounded())

    guard points > 0 else { return nil }

    self.before = before
    self.gained = after - before
    self.points = points
    self.isExam = goalKind == .exam
  }
}

private struct GoalNumber: View {
  let rise: GoalRise

  var body: some View {
    DuelStage(
      title: rise.isExam
        ? Text("Preparation", tableName: "Session", comment: "An exam's preparation")
        : Text("Progress", tableName: "Session", comment: "The goal's progress")
    ) {
      VStack(spacing: 32) {
        GoalPercent(share: rise.before + rise.gained)
        StageGainMeter(before: rise.before, gained: rise.gained)
          .frame(maxWidth: 320)
      }
    } readouts: {
      Label {
        Text(
          "\(rise.points) today", tableName: "Session",
          comment:
            "After an up arrow, under the goal's progress: how many percentage points today added.")
      } icon: {
        Image(systemName: "arrow.up")
      }
      .typeStyle(.body.weight(.medium))
      .monospacedDigit()
      .foregroundStyle(.successText)
    }
  }
}

/// The goal's share, large, with a small percent sign.
private struct GoalPercent: View {
  let share: Double

  var body: some View {
    let percent = Int((min(max(share, 0), 1) * 100).rounded())

    HStack(alignment: .top, spacing: 2) {
      Text(percent, format: .number.locale(.appLanguage))
        .font(.system(size: 88, weight: .semibold, design: .rounded))
        .monospacedDigit()
      Text(verbatim: "%")
        .font(.system(size: 30, weight: .medium, design: .rounded))
        .foregroundStyle(.mutedForeground)
        .padding(.top, 12)
    }
    .foregroundStyle(Color(.foreground))
    .minimumScaleFactor(0.5)
    .lineLimit(1)
  }
}

/// Main's `GainMeter` at its stage size: what there was before, then today's gain taller with a
/// halo, filling in once.
private struct StageGainMeter: View {
  let before: Double
  let gained: Double

  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var filled = false

  var body: some View {
    let had = min(max(before, 0), 1)
    let gain = min(1 - had, max(gained, 0))
    let fills = celebrates && !reduceMotion

    GeometryReader { proxy in
      let gap: CGFloat = 3
      let width = proxy.size.width - gap * 2

      HStack(spacing: gap) {
        Capsule().fill(.success)
          .frame(width: max(width * had, 4), height: 12)
        Capsule().fill(.success)
          .frame(width: max(width * gain, 6), height: 20)
          .background {
            Capsule().fill(Color.success.opacity(0.2)).padding(-4)
          }
          .scaleEffect(x: fills && !filled ? 0.001 : 1, anchor: .leading)
        Capsule().fill(.surface3)
          .frame(height: 12)
      }
      .frame(maxHeight: .infinity)
    }
    .frame(height: 28)
    .task {
      guard fills, !filled else { return }

      withAnimation(.easeOut(duration: .fill).delay(.beat)) {
        filled = true
      }
    }
  }
}

private struct Tomorrow: View {
  let title: String?
  @Binding var reminderOffer: ReminderOfferState?

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      HStack(spacing: 0) {
        StopsLine(
          stops: [StopsLine.Stop(done: false, kind: .lesson)], next: 0, state: .later,
          label: Text("Tomorrow", tableName: "Session", comment: "Tomorrow's lesson")
        )
        .fixedSize()

        LinearGradient(
          colors: [Color.surface3, Color.surface3.opacity(0)], startPoint: .leading,
          endPoint: .trailing
        )
        .frame(height: 2)
      }
      .frame(minHeight: 120)

      VStack(alignment: .leading, spacing: 12) {
        if title != nil {
          Chip(Text("Tomorrow", tableName: "Session", comment: "Tomorrow's lesson"))
        }

        Text(title ?? String(localized: "Tomorrow", table: "Session", comment: "Tomorrow's lesson"))
          .typeStyle(.heroTitle)
          .accessibilityAddTraits(.isHeader)
      }

      if let offer = Binding($reminderOffer) {
        ReminderOfferCard(offer: offer)
          .padding(.top, 16)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
