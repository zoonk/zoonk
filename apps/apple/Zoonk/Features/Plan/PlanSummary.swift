import SwiftUI

/// Main's `PhasesMeter`: a plan's phases as one meter, a part per phase as wide as its time, filled
/// as far as it's done, the current one lighter, and a phase the time left can't cover dashed.
struct PhasesMeter: View {
  let phases: [PlanPhase]

  var body: some View {
    MeterParts(
      parts: phases.map { phase in
        MeterParts.Part(
          weight: phase.weight,
          fill: phase.state == .leftOut
            ? .dashed : .phase(phase.lessonShare, current: phase.state == .current))
      }, minimumWidth: 24)
  }
}

extension GoalPlan {
  /// The phases ahead of the learner: none after the exam, nor one they know or took out; one the
  /// time can't reach stays, dashed.
  var meterPhases: [PlanPhase] {
    phases.filter { phase in
      phase.kind != .afterExam && (phase.state != .leftOut || phase.notPlannedReason == "time")
    }
  }
}

/// Main's `PlanSummary`: how far and until when as two readouts over the phases meter. Each opens
/// what it sums up: the standing its sheet, the meter the exam's path.
struct PlanSummary: View {
  @Environment(PlanStore.self) private var store
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  let context: PlanContext
  let syllabus: GoalSyllabus?
  let opensPath: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline, spacing: 12) {
          standingReadout
          Spacer(minLength: 0)
          PlanEndReadout(context: context)
        }

        VStack(alignment: .leading, spacing: 4) {
          standingReadout
          PlanEndReadout(context: context)
        }
      }

      if !context.isPaused, !context.plan.meterPhases.isEmpty {
        meter
      }
    }
    .layoutBlock(.readout)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("Your plan at a glance", tableName: "Plan", comment: "Spoken name of the Plan's top"))
  }

  // MARK: How far

  @ViewBuilder private var standingReadout: some View {
    if let standing = standingValue {
      Button {
        context.show(.standing)
      } label: {
        standing
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
      }
      .buttonStyle(.plain)
    }
  }

  private var standingValue: AnyView? {
    switch context.goal.kind {
    case .exam:
      guard let preparation = store.standing(goalId: context.goal.id).value?.preparation else {
        return nil
      }

      let percent = preparation.value.formatted(
        .percent.precision(.fractionLength(0)).locale(.appLanguage))

      return AnyView(
        FigureLine(
          AttributedString(
            localized: "**\(percent)** prepared", table: "Plan",
            comment:
              "The exam preparation readout on the Plan, its share drawn large, like \"14% prepared\""
          )))
    case .language:
      guard let language = store.languageStanding(goalId: context.goal.id).value else {
        return nil
      }

      if let assessment = context.plan.placementTest?.languageResult {
        let ranges = PlacementTestCopy.rangeFacts(assessment.skillRanges)

        if !ranges.isEmpty {
          return AnyView(
            Text(verbatim: ranges.joined(separator: " · "))
              .typeStyle(.readout)
              .foregroundStyle(Color(.foreground)))
        }
      }

      return AnyView(
        language.levelValue(dynamicTypeSize: dynamicTypeSize, legibility: legibilityWeight)
          .typeStyle(.momentReadout)
          .foregroundStyle(Color(.foreground)))
    case .learn:
      guard let lessons = syllabus?.lessons else { return nil }

      let share = lessons.total > 0 ? min(1, Double(lessons.done) / Double(lessons.total)) : 0

      return AnyView(
        FigureLine(
          AttributedString(
            localized: "**\(goalProgressPercent(share))** done", table: "Plan",
            comment: "How much of the plan is done, its share drawn large, like \"3% done\"")))
    case .explain:
      return nil
    }
  }

  // MARK: The phases

  /// For an exam it's the door to the whole path, named over the bar (the phase and the day it ends
  /// by) so it isn't read as the "% prepared" above it.
  @ViewBuilder private var meter: some View {
    let phases = context.plan.meterPhases

    if opensPath {
      Button {
        context.show(.path)
      } label: {
        VStack(alignment: .leading, spacing: 8) {
          let current = phases.firstIndex { $0.state == .current }

          Group {
            if dynamicTypeSize.isAccessibilitySize {
              VStack(alignment: .leading, spacing: 4) {
                current.map(phaseName)

                HStack(spacing: 12) {
                  finishDayText(part: .label)
                  Spacer(minLength: 0)
                  DisclosureChevron()
                }
                .layoutRow(.listGroup)
              }
            } else {
              HStack(spacing: 12) {
                if let current {
                  let name = phaseName(current)
                  name.layoutPart(.label, text: name)
                }
                Spacer(minLength: 0)
                finishDayText(part: current == nil ? .label : .value)
                DisclosureChevron()
              }
              .layoutRow(.listGroup)
            }
          }
          .typeStyle(.meta)

          PhasesMeter(phases: phases)
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text("Your path", tableName: "Plan"))
      .accessibilityValue(
        Text(
          verbatim: [
            phases.firstIndex { $0.state == .current }.map { String(localized: phaseCaption($0)) },
            finishDay.map { _ in
              String(localized: context.goal.kind == .exam ? Self.examDay : Self.endDate)
            }, finishDay?.spoken,
          ].compactMap(\.self).joinedFacts()))
    } else {
      PhasesMeter(phases: phases)
    }
  }

  private static let examDay = LocalizedStringResource(
    "Exam day", table: "Plan",
    comment:
      "Spoken before the exam's date over the plan's meter of phases, where a flag marks it.")

  private static let endDate = LocalizedStringResource(
    "End date", table: "Plan",
    comment:
      "Spoken before the goal's end date over the plan's meter of phases, where a flag marks it.")

  /// Main's caption over the meter: the phase at `index`, of how many, and its name.
  private func phaseCaption(_ index: Int) -> LocalizedStringResource {
    let phases = context.plan.meterPhases

    return LocalizedStringResource(
      "Phase \(index + 1) of \(phases.count): \(phases[index].label)", table: "Plan",
      comment:
        "Over the plan's meter of phases: which phase the learner is in, of how many, and its name."
    )
  }

  private func phaseName(_ index: Int) -> Text {
    Text(phaseCaption(index))
      .typeWeight(.medium, legibility: legibilityWeight)
      .foregroundStyle(Color(.foreground))
  }

  /// The flag is the path's own mark for its end, so the date isn't read as the current phase's.
  @ViewBuilder private func finishDayText(part: LayoutPart) -> some View {
    if let day = finishDay {
      let text = Text(verbatim: day.shown)

      HStack(spacing: 4) {
        Image(systemName: "flag")
        text
          .layoutPart(part, text: text)
          .typeStyle(.data)
      }
      .foregroundStyle(.mutedForeground)
      .fixedSize()
    }
  }

  /// The day the readout counts down to: the readout gives the days, this the date. A finish the
  /// readout already shows as its month isn't said twice.
  private var finishDay: (shown: String, spoken: String)? {
    let isExam = context.goal.kind == .exam

    guard context.plan.readoutDaysLeft(isExam: isExam, isPaused: context.isPaused) != nil,
      let finish = context.plan.roadmapFinish(isExam: isExam)
    else {
      return nil
    }

    let day = PlanDate.format(
      finish.isoDate, finish.grain == .day ? .row : .rowMonth, today: context.plan.today,
      year: .always)

    guard finish.estimate else {
      return (day, day)
    }

    return (
      String(
        localized: "~\(day)", table: "Plan", comment: "An estimated day or month, like '~Nov 20'"),
      String(
        localized: "About \(day)", table: "Plan",
        comment:
          "[date-estimate] An estimated day, read aloud; the argument is a day like 'Nov 20'")
    )
  }
}

/// Main's `PlanEndReadout`: until when, as the days left to a date the learner or the exam set,
/// else the month the plan finishes, on the Plan's top and the plan's reveal. It's a step under the
/// readout at the meter's start, so that one is read first.
struct PlanEndReadout: View {
  let context: PlanContext

  var body: some View {
    let plan = context.plan
    let isExam = context.goal.kind == .exam

    if let days = plan.readoutDaysLeft(isExam: isExam, isPaused: context.isPaused) {
      let estimated = plan.schedule.targetDateEstimated
      let countdown = daysLeftText(days, estimated: estimated)

      FigureLine(
        readout(days: days, estimated: estimated, shown: countdown.shown), figure: .readout
      )
      .accessibilityLabel(Text(verbatim: countdown.spoken))
    } else if let finish = plan.roadmapFinish(isExam: isExam) {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        Image(systemName: "flag")
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)

        MonthYear(isoDate: finish.isoDate)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          "You finish \(PlanDate.finishText(finish.isoDate, grain: .month))", tableName: "Plan",
          comment: "Spoken for the flag and month on the Plan's top, like \"You finish March 2027\""
        ))
    }
  }

  private func readout(days: Int, estimated: Bool, shown: String) -> AttributedString {
    if days > 0 && !estimated {
      return AttributedString(
        localized: "**\(days)** days left", table: "Plan",
        comment: "The days left to the goal's date on the Plan, the number drawn large")
    }

    var line = AttributedString(shown)
    let number = String(format: "%lld", locale: Locale.appLanguage, Int64(days))
    if let count = line.range(of: "~\(number)") ?? line.range(of: number) {
      line[count].inlinePresentationIntent = .stronglyEmphasized
    }
    return line
  }
}

extension GoalPlan {
  /// Main's `getPlanDaysLeft`: a paused goal counts no days down to its own date; an exam's comes
  /// all the same.
  func daysLeft(isExam: Bool, isPaused: Bool) -> Int? {
    guard let targetDate = schedule.targetDate, targetDate >= today, isExam || !isPaused else {
      return nil
    }

    return PlanDate.days(from: today, to: targetDate)
  }

  /// The days the Plan's readout counts down: to a date the learner or the exam set, never to an
  /// estimated one of the learner's.
  func readoutDaysLeft(isExam: Bool, isPaused: Bool) -> Int? {
    isExam || !schedule.targetDateEstimated ? daysLeft(isExam: isExam, isPaused: isPaused) : nil
  }
}

/// Main's `PlanStanding`: where the learner stands against the plan's dates, over this week's
/// rings; it opens the schedule.
struct PlanStandingRow: View {
  let context: PlanContext

  var body: some View {
    // A paused goal says so even before its plan has anything to pace.
    if let status = context.plan.status
      ?? (context.isPaused
        ? GoalPlan.Status(
          challenges: nil, days: nil, extraMinutesPerDay: nil, kind: .onTrack, lessons: nil)
        : nil)
    {
      StandingRow(
        standing: standing(status), title: planStatusText(status, isPaused: context.isPaused),
        days: context.plan.week.days.map(\.study), localDate: context.plan.today
      ) {
        context.show(.schedule)
      }
    }
  }

  private func standing(_ status: GoalPlan.Status) -> Standing {
    if planIsResting(status, isPaused: context.isPaused) {
      return .onTrack
    }

    return switch status.kind {
    case .ahead: .ahead
    case .behind, .needsAdjusting, .pastDate: .behind
    case .challengesLeft, .finished, .onTrack: .onTrack
    }
  }
}
