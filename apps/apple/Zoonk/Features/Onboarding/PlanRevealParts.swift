import SwiftUI

/// Main's `RevealReadouts`: what the plan asks a day and when it ends, over its phases: the Plan's
/// own top.
struct RevealReadouts: View {
  let context: PlanContext

  var body: some View {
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
