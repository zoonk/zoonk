import SwiftUI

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
    let parts = line.beforeAndAfterStrong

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
}

extension AttributedString {
  /// The words before and after the bold part, each left out when it has none.
  var aroundStrong: [String] {
    let parts = beforeAndAfterStrong
    return [parts.before, parts.after].filter { !$0.isEmpty }
  }

  var beforeAndAfterStrong: (before: String, after: String) {
    var before = ""
    var after = ""
    var passedStrong = false

    for run in runs {
      if run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true {
        passedStrong = true
      } else if passedStrong {
        after += String(self[run.range].characters)
      } else {
        before += String(self[run.range].characters)
      }
    }

    return (
      before.trimmingCharacters(in: .whitespaces), after.trimmingCharacters(in: .whitespaces)
    )
  }
}
