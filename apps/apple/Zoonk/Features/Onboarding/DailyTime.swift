import SwiftUI

/// Main's `DailyTimePicker`: the time a day, big, opening the times to pick, the suggested one
/// marked. Dimmed while it's `stale`, a suggestion still for the days before.
struct DailyTimeMenu: View {
  let minutes: Int
  let times: [Int]
  let suggested: Int?
  var stale = false
  let onPick: (Int) -> Void

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    Menu {
      Picker(selection: Binding(get: { minutes }, set: { onPick($0) })) {
        ForEach(times, id: \.self) { time in
          Text(TimeAnswer.choiceLabel(time, suggested: suggested))
            .tag(time)
        }
      } label: {
        label
      }
    } label: {
      // The chevron is part of the words, so a time that wraps ends with it, as main's does.
      Text(
        "\(time)\(Text(verbatim: "\u{00A0}"))\(chevron)"
      )
      .typeStyle(.momentReadout)
      .multilineTextAlignment(.leading)
      .foregroundStyle(stale ? .mutedForeground : .primary)
    }
    .accessibilityLabel(label)
    .accessibilityValue(planDurationText(minutes: Double(minutes)))
  }

  /// Main's `BigQuantity`: the units at 0.45 of the number at every text size.
  private var time: Text {
    BigQuantity.text(
      planDurationText(minutes: Double(minutes)),
      unitFont: BigQuantity.unitFont(
        dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight,
        beside: .momentReadout))
  }

  private var label: Text {
    Text("Time a day", tableName: "Onboarding", comment: "Label of the daily study time picker")
  }

  private var chevron: Text {
    Text(Image(systemName: "chevron.down"))
      .font(TypeStyle.section.attributeFont)
      .foregroundStyle(.mutedForeground)
  }
}

/// Main's `DailyTimePicker stepper`: the time a day between a minus and a plus, each a step through
/// the times there are; the time itself still opens the whole list. Dimmed while a change saves.
struct DailyTimeStepper: View {
  let minutes: Int
  let times: [Int]
  let suggested: Int?
  var updating = false
  let onPick: (Int) -> Void

  var body: some View {
    let at = times.firstIndex(of: minutes)
    let less = at.flatMap { $0 > 0 ? times[$0 - 1] : nil }
    let more = at.flatMap { $0 + 1 < times.count ? times[$0 + 1] : nil }

    HStack(spacing: 16) {
      step(to: less, symbol: "minus") {
        Text("Less time", tableName: "Plan", comment: "Lowers the daily study time by one step")
      }

      Menu {
        Picker(selection: Binding(get: { minutes }, set: { onPick($0) })) {
          ForEach(times, id: \.self) { time in
            Text(TimeAnswer.choiceLabel(time, suggested: suggested))
              .tag(time)
          }
        } label: {
          label
        }
      } label: {
        BigQuantity(perDay, style: .momentReadout)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity)
      }
      .accessibilityLabel(label)
      .accessibilityValue(perDay)

      step(to: more, symbol: "plus") {
        Text("More time", tableName: "Plan", comment: "Raises the daily study time by one step")
      }
    }
    .layoutBlock(.readout, text: Text(perDay))
    .opacity(updating ? 0.6 : 1)
    .disabled(updating)
  }

  private var perDay: String {
    String(
      localized: "\(planDurationText(minutes: Double(minutes))) a day", table: "Plan",
      comment: "A plan's time a day when every day has the same, like '15 min a day'")
  }

  private var label: Text {
    Text("Daily study time", tableName: "Plan")
  }

  private func step(to next: Int?, symbol: String, name: () -> Text) -> some View {
    Button {
      if let next {
        onPick(next)
      }
    } label: {
      Label {
        name()
      } icon: {
        Image(systemName: symbol)
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.round)
    .controlSize(.large)
    .disabled(next == nil)
  }
}

/// The time a day with when it finishes beside it, two big numbers side by side, stacked once the
/// text is too big for both. The finish dims while a new one is worked out, and says itself when
/// it changes.
struct DailyTimeRow<Time: View>: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  let finish: PlanForecast?
  var aim: String?
  var reservesFinish = false
  var updating = false
  @ViewBuilder let time: Time

  var body: some View {
    let stacks = dynamicTypeSize.isAccessibilitySize
    let layout =
      stacks
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
      : AnyLayout(HStackLayout(alignment: .lastTextBaseline, spacing: 16))

    layout {
      time

      if let finish {
        let readout = FinishReadout(
          forecast: finish, aim: aim, alignment: stacks ? .leading : .trailing)

        readout
          .frame(maxWidth: .infinity, alignment: stacks ? .leading : .trailing)
          .opacity(updating ? 0.5 : 1)
          .announcesStatus(updating ? nil : readout.spoken)
      } else if reservesFinish {
        Readout(label: " ") {
          Text(verbatim: " ").typeStyle(.readout)
        }
        .hidden()
        .accessibilityHidden(true)
      }
    }
    .layoutBlock(.readout)
  }
}
