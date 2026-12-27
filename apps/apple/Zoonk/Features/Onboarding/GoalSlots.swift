import SwiftUI

/// Main's `GoalSlots`: the learner's goals fill every slot they study at once, and what they tried
/// to start is the dashed one that doesn't fit: `waitingName` gives it its letter over its label, a
/// new goal with no name yet a plus, which says it alone.
struct GoalSlots: View {
  let goals: [LearnerGoal]
  let waitingName: String?
  let label: Text
  var spoken: Text?

  @ScaledMetric(relativeTo: .body) private var slot = 56.0

  var body: some View {
    LazyVGrid(
      columns: [GridItem(.adaptive(minimum: slot + 16), spacing: 12, alignment: .topLeading)],
      alignment: .leading, spacing: 16
    ) {
      ForEach(goals) { goal in
        item(
          letter: goal.displayName, flag: goal.languageFlag.flatMap(flagEmoji),
          company: goal.company?.brand, dashed: false
        ) {
          Text(goal.displayName)
            .foregroundStyle(.mutedForeground)
        }
        .accessibilityLabel(Self.spokenName(goal))
      }

      item(letter: waitingName, flag: nil, dashed: true) {
        if waitingName != nil {
          label
            .typeWeight(.medium)
        }
      }
      .accessibilityLabel(spoken ?? label)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("Your goals", tableName: "Navigation"))
    .listBlock()
  }

  /// Main's `GoalCountryName`: a language goal's chosen country follows its name.
  private static func spokenName(_ goal: LearnerGoal) -> Text {
    guard let variety = goal.variety, variety.region != nil else {
      return Text(verbatim: goal.spokenName)
    }

    return Text(
      "\(goal.displayName), \(variety.name)", tableName: "Navigation",
      comment:
        "Spoken for a goal's slot: the goal's name, then the language and country the learner chose, such as “Spanish (Argentina)”"
    )
  }

  private func item(
    letter: String?, flag: String?, company: Brand? = nil, dashed: Bool,
    @ViewBuilder name: () -> some View
  ) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xxl, style: .continuous)

    return VStack(alignment: .leading, spacing: 8) {
      Group {
        if let company {
          CompanyMark(company, size: 32)
        } else if let flag {
          Text(verbatim: flag)
        } else if let letter {
          Text(verbatim: String(letter.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
            .foregroundStyle(Color(.foreground))
        } else {
          Image(systemName: "plus")
            .foregroundStyle(.mutedForeground)
        }
      }
      .typeStyle(.section)
      .accessibilityHidden(true)
      .frame(width: slot, height: slot)
      .background(dashed ? AnyShapeStyle(.clear) : AnyShapeStyle(.muted), in: shape)
      .overlay {
        if dashed {
          shape.strokeBorder(
            .mutedForeground.opacity(0.5), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
        }
      }

      name()
        .typeStyle(.body)
        .lineLimit(2, reservesSpace: true)
    }
    .accessibilityElement(children: .combine)
  }
}

extension GoalSlots {
  /// Under the dashed slot of the goal or course a learner at the limit tried to start.
  static let newGoal = Text(
    "New goal", tableName: "Navigation",
    comment:
      "Under the dashed slot of the goal or course the learner tried to start, beside the goals that fill every slot."
  )
}
