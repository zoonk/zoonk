import SwiftUI

/// Where a finished goal can go on: its path runs from the finish flag to a new first stop, over the
/// offer, or ends on the flag over the related courses. The story's last screen, and Today's page for a finished goal.
struct NextLevelStage: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.stagePage) private var page

  let offer: NextLevelOffer
  var arrives = false
  /// On Today, under the page's title, the line needs no room of its own above it.
  var isUnderTitle = false

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      if page != .words {
        line
          .frame(maxWidth: 480)
          .accessibilityHidden(true)
          .modifier(StartRoom(isOn: !isUnderTitle))
      }

      if page != .object {
        words
          .modifier(StartRoom(isOn: page == .words))
      }

      if page != .object, !offer.courses.isEmpty {
        DividedRows {
          ForEach(offer.courses) { course in
            Button {
              router.open(.course(courseId: course.courseId, title: course.title))
            } label: {
              offer.courseRow(course)
                .disclosureChevron()
                .paddedAsDividedRow()
            }
            .padsItselfAsDividedRow()
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// The path runs from the finish flag on to the next level's first stop; with no next level, it
  /// ends on the flag.
  private var line: StopsLine {
    offer.isOneStep
      ? StopsLine(
        stops: [.init(.done), .init(.done), .init(.flag), .init(.later)], next: 3, runsOn: true,
        label: Text(verbatim: ""), arrives: arrives)
      : StopsLine(
        stops: [.init(.done), .init(.done), .init(.flag)], size: .large,
        label: Text(verbatim: ""), arrives: arrives)
  }

  @ViewBuilder
  private var words: some View {
    if offer.isOneStep {
      leveled(offer.title)
    } else {
      StageStartWords(title: offer.title, isUnderTitle: isUnderTitle)
    }
  }

  private func leveled(_ title: String) -> some View {
    StageStartWords(
      chip: Text(
        "Next level", tableName: "Session",
        comment: "Over the title of an offer to study the next level of a finished goal."),
      title: title,
      isUnderTitle: isUnderTitle,
      line: offer.courses.isEmpty
        ? String(
          localized: "Starts where you finished.", table: "Session",
          comment: "Under the title of an offer to study the next level of a finished goal.") : nil)
  }
}

private struct StartRoom: ViewModifier {
  let isOn: Bool

  func body(content: Content) -> some View {
    if isOn {
      content.stageStartRoom()
    } else {
      content
    }
  }
}

extension NextLevelOffer {
  var courses: [Related.Course] {
    switch self {
    case .level(let level): level.field.map { [$0] } ?? []
    case .related(let related): related.courses
    case .aim: []
    }
  }

  @MainActor
  func courseRow(_ course: Related.Course) -> some View {
    ListRow(
      course.title,
      description: isOneStep
        ? Text(
          "See the full course", tableName: "Plan",
          comment: "Opens the Library course the plan is built from") : nil
    ) {
      Image(systemName: "books.vertical")
        .imageScale(.small)
    }
  }

  /// What the offer is called wherever it shows: the story, Today and the Plan. The next level is
  /// called by the goal's own name, under the "Next level" chip.
  var title: String {
    switch self {
    case .level(let level):
      level.title
    case .aim(let aim):
      String(
        localized: "Aim for \(aim.to)", table: "Session",
        comment:
          "Title of the offer to go on to a language's next level once the learner finished one. The argument is a level, like B2."
      )
    case .related:
      String(
        localized: "Related courses", table: "Session",
        comment: "Title over a few courses the learner could study after finishing their goal.")
    }
  }

  /// Related courses are opened from their rows instead.
  var isOneStep: Bool {
    if case .related = self { false } else { true }
  }

  /// "Keep going": the next level's goal, or a language goal's higher aim. False when it didn't save.
  @MainActor
  func accept(plans: PlanStore, learner: LearnerSummaryStore) async -> Bool {
    switch self {
    case .level(let level):
      if let started = level.startedGoalId {
        if case .done = await learner.switchGoal(to: started) { return true }
        return false
      }

      if case .done(true) = await plans.continueAtNextLevel(goalId: level.goalId) { return true }
      return false
    case .aim(let aim):
      switch await plans.change(goalId: aim.goalId, edits: [.aim(aim.to)]) {
      case .done(.applied), .done(.saved), .done(.unchanged), .done(.undone): return true
      case .done(.invalid), .failed, .obsolete: return false
      }
    case .related:
      return false
    }
  }
}
