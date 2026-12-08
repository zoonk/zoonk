import SwiftUI

enum RevealPlacement {
  case setup
  case today
}

struct RevealHeading: View {
  let goalName: String
  let placement: RevealPlacement

  var goalLine: String? {
    placement == .setup ? goalName : nil
  }

  var body: some View {
    StepHeader(
      title: Text(.planReady), description: goalLine.map { Text(verbatim: $0) },
      linesUpWithSteps: false, buddy: .cheer)
  }
}

/// Main's `RevealReadouts`: what the plan asks a day and when it ends, over its phases: the Plan's
/// own top. It opens the plan's editor, where the time and the date change.
struct RevealReadouts: View {
  let context: PlanContext
  let adjust: () -> Void

  var body: some View {
    Button(action: adjust) {
      readouts
    }
    .tint(.primary)
    .accessibilityElement(children: .combine)
    .accessibilityHint(
      Text("Adjust plan", tableName: "Plan", comment: "Opens the plan's settings to change them"))
  }

  private var readouts: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline, spacing: 12) {
          timeReadout
          Spacer(minLength: 0)
          PlanEndReadout(context: context)
        }

        VStack(alignment: .leading, spacing: 4) {
          timeReadout
          PlanEndReadout(context: context)
        }
      }
      // Main's chevron sits beside the readouts; the meter under them runs the column's width.
      .disclosureChevron()

      if !context.plan.meterPhases.isEmpty {
        PhasesMeter(phases: context.plan.meterPhases)
      }
    }
    .layoutBlock(.readout)
  }

  /// The time a day, big; a week that isn't the same every day says which days or the weekend's
  /// time under it.
  @ViewBuilder private var timeReadout: some View {
    let schedule = context.plan.schedule
    let time = planDurationText(minutes: Double(schedule.shape.weekdays))

    if schedule.shape.weekend == nil, schedule.weekdayMinutes.allSatisfy({ $0 > 0 }) {
      FigureLine(
        AttributedString(
          localized: "**\(time)** a day", table: "Onboarding",
          comment:
            "The plan's time a day on its reveal, the time drawn large, like \"15 min a day\""
        ))
    } else {
      VStack(alignment: .leading, spacing: 4) {
        FigureLine(AttributedString(time).strong)

        Text(verbatim: weekLine)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
    }
  }

  private var weekLine: String {
    let schedule = context.plan.schedule

    if let weekend = schedule.shape.weekend {
      return String(
        localized: "\(planDurationText(minutes: Double(weekend))) on weekends",
        table: "Onboarding",
        comment: "Under the plan's time a day when weekends have their own time")
    }

    return studyDaysText(schedule.weekdayMinutes)
  }
}

extension AttributedString {
  fileprivate var strong: AttributedString {
    var copy = self
    copy.inlinePresentationIntent = .stronglyEmphasized
    return copy
  }
}

extension StudyBlock {
  var opensFromReveal: Bool {
    !isFinished && waitReason == nil
  }
}

extension StudyDay {
  /// Main's `findRevealStart`: the day's next step when it can open now; nil sends the reveal's
  /// action to Today instead.
  var revealStart: StudyBlock? {
    nextBlock.flatMap { $0.opensFromReveal ? $0 : nil }
  }

  var hasFinishedStep: Bool {
    blocks.contains(where: \.isFinished)
  }
}

/// How the reveal's action ended when it didn't open the step.
enum RevealStartFailure {
  case save
  case open
}

extension EnvironmentValues {
  /// Today keeps the reveal's start above its states: ending the reveal swaps Today's reveal for
  /// the day before the step opens.
  @Entry var revealStart: VisitRequest<RevealStartFailure>?
}

/// What the reveal's action does: lesson 1, the day's next step, or Today when nothing opens yet.
enum RevealAction: Equatable {
  /// A step of the first day is done.
  case keepGoing
  case lessonOne
  case step
  case today

  init(_ day: StudyDay?) {
    if day?.hasFinishedStep == true {
      self = .keepGoing
    } else if let step = day?.revealStart {
      self = step.kind == .learn ? .lessonOne : .step
    } else {
      self = .today
    }
  }

  var label: Text {
    switch self {
    case .keepGoing:
      Text(
        "Continue", tableName: "Onboarding",
        comment: "Opens the plan's next step once a lesson of its first day is done")
    case .lessonOne:
      Text("Start lesson 1", tableName: "Onboarding")
    case .step:
      Text("Start", tableName: "Onboarding", comment: "[start-button] Opens the plan's first step")
    case .today:
      Text("Go to Today", tableName: "Onboarding")
    }
  }
}

/// The reveal's action: it opens the day's next step the way Today's row does, so the learner
/// comes back from it to Today; with none to open, Today. Either way the reveal ends first: until
/// that's saved, Today brings the learner back to it, so a failed save stays there to try again.
@MainActor
struct RevealStarter {
  let router: AppRouter
  let markRevealed: () async throws -> Void
  /// The step opens over Today, and the session screen reads the day from it.
  let readToday: () async -> Void
  let open: (StudyBlock, StudyDay) async -> MutationResult<StudyDestination>

  func start(on day: StudyDay?) async -> RevealStartFailure? {
    let shown = router.shown

    do {
      try await markRevealed()
    } catch is CancellationError {
      return nil
    } catch {
      return .save
    }

    await readToday()

    // A learner who left the reveal while it saved isn't taken anywhere.
    guard !Task.isCancelled, router.shown == shown else {
      return nil
    }

    guard let day, let next = day.revealStart else {
      router.showRoot(of: .today)
      return nil
    }

    if day.waitsForStart(next) {
      router.showRoot(of: .today)
      router.showIntro(of: next)
      return nil
    }

    switch await open(next, day) {
    // The day changed under the reveal: it reads the day again, as Today would.
    case .done(.changed):
      break
    case .done(let destination) where !Task.isCancelled && router.shown == shown:
      router.showRoot(of: .today)
      router.openStudy(destination)
    case .failed:
      return .open
    case .done, .obsolete:
      break
    }

    return nil
  }
}

/// Main's `RevealFirstStep`: what starts now, at the head of the plan, held like Today's next row.
/// Tapping it does what the screen's action does. A row of the path it heads.
struct RevealFirstStep: View {
  let block: StudyBlock
  /// Nothing is done yet: a lesson is the plan's first.
  let isFirst: Bool
  let isBusy: Bool
  let start: () -> Void

  var body: some View {
    Button(action: start) {
      ListRow(
        Text(verbatim: block.displayTitle),
        description: isFirst && block.kind == .learn
          ? Text("Lesson 1", tableName: "Onboarding") : nil
      ) {
        KindMark(kind: block.learnKind)
      } trailing: {
        Text(studyDuration(minutes: block.estimatedMinutes))
          .coveredBySpinner(isBusy, alignment: .trailing)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .disclosureChevron()
      .paddedAsDividedRow()
    }
    .foregroundStyle(.primary)
    .padsItselfAsDividedRow()
    .accessibilityBusy(isBusy)
    .currentRow()
  }
}
