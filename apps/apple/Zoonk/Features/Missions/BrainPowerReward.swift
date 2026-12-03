import SwiftUI

/// Main's `BrainPowerAmount`: the Brain Power a task or the day's missions give, its mark and
/// number in Brain Power's violet, then its short form; earned, the number is a chip. VoiceOver
/// hears it through `BrainPowerReward`'s label or the row it sits in.
struct BrainPowerAmount: View {
  let points: Int
  let earned: Bool
  var measuresRowValue = false

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    let valuePart: RowValuePart = measuresRowValue && isStacked ? .glyphs : .declared

    valuePart.report(
      HStack(spacing: 6) {
        Label {
          Text(points, format: .number.sign(strategy: .always()))
        } icon: {
          Image(systemName: earned ? "checkmark" : "brain")
        }
        .labelStyle(.titleAndIcon)
        .typeStyle(.small.weight(.semibold).monospaced())
        .foregroundStyle(earned ? Color(.background) : .brainText)
        .padding(.horizontal, earned ? 6 : 0)
        .padding(.vertical, 2)
        .background {
          // `brainText`, since the page's color on `brain` is under AA in light.
          if earned {
            Capsule().fill(.brainText)
          }
        }

        let unit = Text(
          "BP", tableName: "Today",
          comment:
            "Brain Power's short form after an amount, as in “+50 BP”. Use the short form the style guide gives."
        )
        let part: RowValuePart = measuresRowValue && !isStacked ? .text(unit) : .declared
        part.report(unit)
          .typeStyle(.small)
          .foregroundStyle(.mutedForeground)
      })
  }
}

/// Main's `BrainPowerReward`: the day's missions bonus as `BrainPowerAmount`. Tapping it says what
/// Brain Power is.
struct BrainPowerReward: View {
  let points: Int
  let earned: Bool

  @Environment(AppRouter.self) private var router

  var body: some View {
    Button {
      router.open(.statistics(section: .level))
    } label: {
      BrainPowerAmount(points: points, earned: earned)
    }
    .buttonStyle(.plain)
    .help(
      Text("Brain Power", tableName: "Session", comment: "Beside the Brain Power a task earned")
    )
    .accessibilityLabel(
      earned
        ? Text(
          "\(points) Brain Power earned for today's missions", tableName: "Today",
          comment: "The missions' bonus, earned")
        : Text(
          "\(points) Brain Power for finishing them", tableName: "Today",
          comment: "The missions' reward")
    )
  }
}

/// What a task's end earned, under its title: "+12 Brain Power". One sentence, so a translation
/// puts the counting number where its language does.
struct EarnedBrainPower: View {
  let points: Int

  var body: some View {
    let line = AttributedString(
      localized: "**+\(points)** Brain Power", table: "Session",
      comment:
        "What a task earned, under its title: the number in bold is drawn large and counts up, the words small beside it, like “+12 Brain Power”."
    )
    let parts = Self.parts(line)

    HStack(alignment: .firstTextBaseline, spacing: 0) {
      if !parts.before.isEmpty {
        words(parts.before)
          .padding(.trailing, 0.1 * 24)
      }

      EarnedNumber(value: points)
        .typeStyle(.readout)
        .foregroundStyle(.brainText)

      if !parts.after.isEmpty {
        words(parts.after)
          .padding(.leading, 0.1 * 24)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(String(line.characters)))
  }

  private func words(_ text: String) -> some View {
    Text(verbatim: text)
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
  }

  /// The words before and after the bold number.
  static func parts(_ line: AttributedString) -> (before: String, after: String) {
    var before = ""
    var after = ""
    var passedNumber = false

    for run in line.runs {
      if run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true {
        passedNumber = true
      } else if passedNumber {
        after += String(line[run.range].characters)
      } else {
        before += String(line[run.range].characters)
      }
    }

    return (
      before.trimmingCharacters(in: .whitespaces), after.trimmingCharacters(in: .whitespaces)
    )
  }
}
