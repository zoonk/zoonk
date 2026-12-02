import SwiftUI

extension PlanPhase {
  /// Exam phases come without a name, so the app names them by what they're for.
  var title: String {
    if let name, !name.isEmpty {
      return name
    }

    switch kind {
    case .foundations:
      return String(
        localized: "Foundations", table: "Plan", comment: "Name of an exam plan's first phase")
    case .gaps:
      return String(
        localized: "Fill the gaps", table: "Plan",
        comment: "Name of an exam plan's phase that fills gaps")
    case .practice:
      return String(
        localized: "Practice", table: "Plan", comment: "Name of an exam plan's practice phase")
    case .finalStretch:
      return String(
        localized: "Final stretch", table: "Plan",
        comment: "Name of an exam plan's last phase before the exam")
    case .afterExam:
      return String(
        localized: "After the exam", table: "Plan",
        comment: "Name of the phase that goes on after the exam")
    case .learn:
      return placeName
    }
  }

  /// The phase by its place in the plan, "Phase 2".
  var placeName: String { Self.placeName(at: index) }

  /// A phase with no name of its own, by its place in the plan (from 0), wherever it's named: the
  /// plan and a test's result that starts the learner in it.
  static func placeName(at index: Int) -> String {
    String(
      localized: "Phase \(index + 1)", table: "Plan",
      locale: .appLanguage, comment: "Name of an unnamed phase by its number")
  }

  /// Main's `getPhaseWeight`: its days while it has dates, else its hours, so every drawing of the
  /// phases shares one scale, time.
  var weight: Double {
    guard let startDate, let endDate else {
      return max(1, hours ?? 1)
    }

    return Double(max(1, PlanDate.days(from: startDate, to: endDate) + 1))
  }
}

func planDurationText(minutes: Double) -> String {
  progressLearningTime(Int((minutes * 60).rounded()))
}

/// Main's `DailyTimeValue`: the time a day, and the weekend's when it has its own, in the same words
/// wherever the plan says it. Alone in the "Daily study time" row the time is a value; anywhere
/// else ([perDay]) it says "a day".
func dailyTimeText(_ shape: GoalPlan.WeekShape, perDay: Bool = false) -> (
  text: String, hasWeekend: Bool
) {
  let weekdays = planDurationText(minutes: Double(shape.weekdays))

  guard let weekend = shape.weekend else {
    return (
      perDay
        ? String(
          localized: "\(weekdays) a day", table: "Plan",
          comment: "A plan's time a day when every day has the same, like '15 min a day'")
        : weekdays,
      false
    )
  }

  return (
    String(
      localized: "\(weekdays) · \(planDurationText(minutes: Double(weekend))) weekends",
      table: "Plan",
      comment:
        "A plan's time a day, then its own weekend time, like '20 min · 30 min weekends'"),
    true
  )
}

/// Where a phase ends: at the end of its row, in a column of dates, "Dec 12", "~Dec 12", "~Mar" or
/// "~2030"; under the roadmap's bar, on its own, "Ends Dec 12" or "Ends ~Dec 12". A phase whose work
/// has no day yet comes "Later".
struct PhaseEnd: Equatable {
  let shown: String
  let line: String
  let spoken: String
  var isDate = true

  static let later = PhaseEnd(
    shown: String(localized: "Later", table: "Plan"),
    line: endsLater, spoken: endsLater, isDate: false)

  private static var endsLater: String {
    String(
      localized: "Ends later", table: "Plan")
  }

  private init(shown: String, line: String, spoken: String, isDate: Bool) {
    self.shown = shown
    self.line = line
    self.spoken = spoken
    self.isDate = isDate
  }

  init(_ isoDate: String, estimate: Bool, grain: DateGrain, today: String) {
    let date = PlanDate.text(isoDate, today: today, grain: grain)

    guard estimate else {
      shown = date
      spoken = String(
        localized: "Ends \(date)", table: "Plan",
        comment:
          "When a phase of the plan ends, under the plan's phase bar and read aloud; the argument is a day like 'Dec 12'"
      )
      line = spoken
      return
    }

    shown = String(
      localized: "~\(date)", table: "Plan", comment: "An estimated day or month, like '~Nov 20'")

    switch grain {
    case .day:
      line = String(
        localized: "Ends ~\(date)", table: "Plan",
        comment:
          "Under the plan's phase bar: when the current phase ends, about; the argument is a day like 'Dec 12'"
      )
      spoken = String(
        localized: "Ends around \(date)", table: "Plan",
        comment:
          "When a phase of the plan ends, about, read aloud; the argument is a day like 'Dec 12'")
    case .month:
      line = String(
        localized: LocalizedStringResource(
          "endsAboutMonthShown", defaultValue: "Ends ~\(date)", table: "Plan",
          comment:
            "Under the plan's phase bar: when the current phase ends, about; the argument is a month like 'Jan' or 'Jan 2028'"
        ))
      spoken = String(
        localized: LocalizedStringResource(
          "endsAboutMonth", defaultValue: "Ends around \(date)", table: "Plan",
          comment:
            "When a phase of the plan ends, about, read aloud; the argument is a month like 'Jan' or 'Jan 2028'"
        ))
    case .year:
      line = String(
        localized: LocalizedStringResource(
          "endsAboutYearShown", defaultValue: "Ends ~\(date)", table: "Plan",
          comment:
            "Under the plan's phase bar: when the current phase ends, about; the argument is a year like '2030'"
        ))
      spoken = String(
        localized: LocalizedStringResource(
          "endsAboutYear", defaultValue: "Ends around \(date)", table: "Plan",
          comment:
            "When a phase of the plan ends, about, read aloud; the argument is a year like '2030'"))
    }
  }

  /// At the end of a row: a date in the data face, "Later" in words.
  var when: PlanWhen {
    let text = Text(verbatim: shown).accessibilityLabel(Text(verbatim: spoken))
    return isDate ? .date(text) : .words(text)
  }
}

extension GoalPlan {
  /// Main's `getPhaseEnd`: nothing for a phase behind the learner. A learning phase's end is an
  /// estimate while it's ahead, and while it's current with its challenge, which has no booked
  /// day, still to come. A phase that ends on its challenge's day is an estimate too, and so is
  /// every phase of a plan whose own date is one, since its phases are laid out back from it.
  /// `monthly` gives every phase its month, for a plan seen whole before it starts.
  func phaseEnd(_ phase: PlanPhase, monthly: Bool = false) -> PhaseEnd? {
    guard phase.state == .current || phase.state == .upcoming else {
      return nil
    }

    if phase.later == true {
      return .later
    }

    // A last phase without a day of its own ends with the plan.
    guard let lastDay = phase.untilDate else {
      guard phase.index == phases.last(where: { $0.kind != .afterExam })?.index,
        let endDate = estimate.endDate
      else {
        return nil
      }

      return PhaseEnd(endDate, estimate: true, grain: finishGrain(endDate), today: today)
    }

    let learns = phase.kind == .learn || phase.kind == .afterExam
    let ahead = phase.state == .upcoming
    let isEstimate =
      phase.endingChallengeDay != nil || schedule.targetDateEstimated
      || (learns && (ahead || phase.checkpoint?.state == .upcoming))

    let grain = phaseGrain(lastDay, phase: phase, estimate: isEstimate)

    return PhaseEnd(
      lastDay, estimate: isEstimate, grain: monthly && grain == .day ? .month : grain,
      today: today)
  }

  /// When the plan finished, or the goal's date or estimated end while it's under way.
  func roadmapFinish(isExam: Bool) -> (isoDate: String, estimate: Bool, grain: DateGrain)? {
    if !isExam, let end {
      return end.finishedOn.map { ($0, false, .day) }
    }

    if let targetDate = schedule.targetDate {
      return (
        targetDate, schedule.targetDateEstimated, schedule.targetDateNamedMonth ? .month : .day
      )
    }

    guard !isExam, let endDate = estimate.endDate else {
      return nil
    }

    return (endDate, true, finishGrain(endDate))
  }

  /// A plan without a date whose work goes past the years it lays out: its path ends open.
  var finishesLater: Bool {
    end == nil && schedule.targetDate == nil && estimate.forecast == .beyond
  }

  /// Main's `getPhaseEndPrecision`: an estimated end where a plan without a date finishes is dated
  /// as the finish is, and any other by how near it is, whether the phase is ahead or under way.
  func phaseGrain(_ isoDate: String, phase: PlanPhase, estimate isEstimate: Bool = true)
    -> DateGrain
  {
    guard isEstimate else {
      return .day
    }

    if schedule.targetDate == nil, isoDate == estimate.endDate, estimate.precision != nil {
      return finishGrain(isoDate)
    }

    return estimateGrain(isoDate, precision: phase.precision)
  }

  /// The finish is dated as core forecasts it, by how near it is when an older plan doesn't say.
  private func finishGrain(_ isoDate: String) -> DateGrain {
    switch estimate.precision {
    case .year: .year
    case .month: .month
    case nil: estimateGrain(isoDate, precision: nil)
    }
  }

  /// An estimate past six weeks from this week's start names only its month, and one core says is
  /// years away only its year.
  private func estimateGrain(_ isoDate: String, precision: PlanForecast.Precision?) -> DateGrain {
    if precision == .year {
      return .year
    }

    return PlanDate.isNear(isoDate, to: week.startDate) ? .day : .month
  }
}

extension PlanPhase {
  /// Its row on the path says what the learner can do once it's done, where the plan names that.
  var label: String {
    milestone ?? title
  }

  /// The day the phase is behind you: it ends with its challenge, which can come after its last
  /// lesson.
  var untilDate: String? {
    endingChallengeDay ?? endDate
  }

  /// The day of a challenge still ahead that comes on or after the phase's last lesson.
  var endingChallengeDay: String? {
    guard let endDate, let challenge = checkpoint?.date, checkpoint?.state == .upcoming,
      challenge >= endDate
    else {
      return nil
    }

    return challenge
  }
}

/// A paused goal rests unless its plan is already over or its date passed.
func planIsResting(_ status: GoalPlan.Status, isPaused: Bool) -> Bool {
  isPaused && ![.finished, .pastDate, .challengesLeft].contains(status.kind)
}

/// The plan's state, one wording everywhere it shows.
func planStatusText(_ status: GoalPlan.Status, isPaused: Bool) -> String {
  if planIsResting(status, isPaused: isPaused) {
    return String(localized: "Paused", table: "Plan", comment: "State of a paused goal's plan")
  }

  switch status.kind {
  case .ahead:
    return String(
      localized: "\(status.days ?? 0) days ahead", table: "Plan",
      locale: .appLanguage, comment: "State of a plan the learner is ahead of, in days")
  case .behind:
    if let lessons = status.lessons, lessons > 0 {
      return String(
        localized: "\(lessons) lessons behind", table: "Plan",
        locale: .appLanguage,
        comment: "State of a plan the learner is behind, in lessons from earlier days")
    }

    return String(
      localized: "\(status.days ?? 0) days behind", table: "Plan",
      locale: .appLanguage, comment: "State of a plan the learner is behind, in days")
  case .challengesLeft:
    return String(
      localized: "\(status.challenges ?? 0) challenges to go", table: "Plan",
      locale: .appLanguage, comment: "State of a plan with every lesson done and challenges left")
  case .finished:
    return String(localized: "Finished", table: "Plan", comment: "State of a finished plan")
  case .needsAdjusting:
    return String(
      localized: "Needs adjusting", table: "Plan",
      comment:
        "A plan's status: it has more lessons than days left, so the learner should change their time or date."
    )
  case .onTrack:
    return String(
      localized: "Up to date", table: "Plan", comment: "State of a plan the learner keeps up with")
  case .pastDate:
    return String(
      localized: "Date passed", table: "Plan", comment: "State of a plan whose date passed")
  }
}

func planFinish(_ context: PlanContext) -> PlanWhen? {
  let plan = context.plan

  guard context.goal.status != .paused else { return nil }

  guard let finish = plan.roadmapFinish(isExam: context.goal.kind == .exam) else {
    return plan.finishesLater ? PhaseEnd.later.when : nil
  }

  return .date(
    finish.estimate
      ? PlanDate.estimateText(finish.isoDate, today: plan.today, grain: finish.grain)
      : Text(PlanDate.text(finish.isoDate, today: plan.today, grain: finish.grain)))
}

/// The plan's test of what the learner knows, and the places a phone lists nowhere else: the
/// lessons done, the mind maps and the exam's page.
struct PlanMoreSection: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(\.tabBarPlacement) private var tabBarPlacement

  let goal: LearnerGoal
  var testRow: PlanTestRow?

  var body: some View {
    let places = learner.summary.value?.places
    let hasPlaces =
      places?.savedLessons == true || places?.completedLessons == true || places?.mindMaps == true
      || goal.kind == .exam
    // A sidebar that lists the study places leaves only the test here.
    let listsPlaces = tabBarPlacement?.listsStudyPlaces != true && hasPlaces

    if listsPlaces || testRow != nil {
      PageSection {
        testRow

        if listsPlaces {
          PlanStudyPlaceRows()
        }

        if listsPlaces, goal.kind == .exam {
          PageLink(route: .exam) {
            Label {
              Text("About the exam", tableName: "Plan", comment: "Opens the exam's page")
            } icon: {
              Image(systemName: "graduationcap")
            }
          }
        }
      } header: {
        SectionTitle(
          Text("More", tableName: "Plan", comment: "Section of other places the Plan leads to"))
      }
    }
  }
}

func studyDaysText(_ weekdayMinutes: [Int]) -> String {
  let days = ScheduleTime.mondayFirst.filter {
    weekdayMinutes.indices.contains($0) && weekdayMinutes[$0] > 0
  }
  let symbol = { PlanDate.weekdayName(number: $0, short: true) }

  if days.count == 7 {
    return String(localized: "Every day", table: "Plan", comment: "Study days: all seven")
  }

  let positions = days.compactMap { ScheduleTime.mondayFirst.firstIndex(of: $0) }
  let isOneRun = positions.enumerated().allSatisfy { index, position in
    index == 0 || position == positions[index - 1] + 1
  }

  if let first = days.first, let last = days.last, days.count >= 3, isOneRun {
    return String(
      localized: "\(symbol(first)) – \(symbol(last))", table: "Plan",
      comment: "Study days as a run, from its first weekday to its last")
  }

  return days.map(symbol).formatted(.list(type: .and, width: .narrow))
}
