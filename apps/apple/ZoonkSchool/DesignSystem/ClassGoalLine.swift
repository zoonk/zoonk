import SwiftUI

/// What a class does together this week: four buddies on one line, going to one flag. It has no
/// number, no name and no days left, so nobody can be behind.
struct ClassGoalLine: View {
  let share: Double

  var body: some View {
    Section {
      ClassGoalRoad(share: share).listBlock()
    } header: {
      SectionTitle(ClassGoalRoad.title(share))
    }
  }
}

/// That line under its title, where it's one thing among others.
struct ClassGoal: View {
  let share: Double
  let hasBuddies: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ClassGoalRoad.title(share).sectionTitleStyle()
      ClassGoalRoad(share: share, hasBuddies: hasBuddies)
    }
  }
}

/// That line alone.
struct ClassGoalRoad: View {
  /// The order the class's wall shows them in.
  static let team: [BuddyKind] = [.beep, .noodle, .zu, .otto]

  let share: Double
  /// False from 13 up, where the line and the flag say it.
  var hasBuddies = true

  private var isThere: Bool { share >= 1 }

  var body: some View {
    VStack(spacing: 0) {
      WalkedLine(share: min(max(share, 0), 1)) {
        HStack(alignment: .bottom, spacing: -6) {
          ForEach(hasBuddies ? Self.team : [], id: \.self) { kind in
            BuddyFigure(
              look: .atSchool(kind), height: 48, expression: isThere ? .cheer : .happy)
          }
        }

        Image(systemName: isThere ? "flag.fill" : "flag")
          .typeStyle(.section)
          .foregroundStyle(Color(.foreground))
      }

      Meter(value: share)
    }
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "\(share, format: .share()) done", tableName: "Study",
        comment: "How much of a subject or a class's goal is done, such as “45% done”."))
  }

  static func title(_ share: Double) -> Text {
    share >= 1
      ? Text(
        "Our class did it!", tableName: "Study",
        comment: "A whole class got to what it was doing together this week.")
      : Text(
        "Our class this week", tableName: "Study",
        comment: "Above how far a school class is with what it does together this week.")
  }
}

/// The team as far along the room before the flag as they've come.
private struct WalkedLine: Layout {
  let share: Double

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
    return CGSize(
      width: proposal.width ?? sizes.reduce(0) { $0 + $1.width },
      height: sizes.map(\.height).max() ?? 0)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    guard let team = subviews.first, let flag = subviews.last else { return }
    let (walkers, end) = (team.sizeThatFits(.unspecified), flag.sizeThatFits(.unspecified))
    let room = max(0, bounds.width - walkers.width - end.width)
    team.place(
      at: CGPoint(x: bounds.minX + room * share, y: bounds.maxY), anchor: .bottomLeading,
      proposal: .unspecified)
    flag.place(
      at: CGPoint(x: bounds.maxX, y: bounds.maxY), anchor: .bottomTrailing, proposal: .unspecified)
  }
}
