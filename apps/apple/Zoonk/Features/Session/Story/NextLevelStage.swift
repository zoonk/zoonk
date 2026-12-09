import SwiftUI

/// Where a finished goal can go on: its path runs from the finish flag to a new first stop, over the
/// offer. The story's last screen, and Today's page for a finished goal.
struct NextLevelStage: View {
  @Environment(AppRouter.self) private var router

  let offer: NextLevelOffer
  var arrives = false

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      StopsLine(
        stops: [.init(.done), .init(.done), .init(.flag), .init(.later)], next: 3, runsOn: true,
        label: Text(verbatim: ""), arrives: arrives
      )
      .frame(maxWidth: 480)
      .accessibilityHidden(true)
      .stageStartRoom()

      words

      if case .related(let related) = offer {
        DividedRows {
          ForEach(related.courses) { course in
            Button {
              router.open(.course(courseId: course.courseId, title: course.title))
            } label: {
              ListRow(course.title) {
                Image(systemName: "books.vertical")
              }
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

  @ViewBuilder
  private var words: some View {
    if offer.isOneStep {
      leveled(offer.title)
    } else {
      StageStartWords(title: offer.title)
    }
  }

  private func leveled(_ title: String) -> some View {
    StageStartWords(
      chip: Text(
        "Next level", tableName: "Session",
        comment: "Over the title of an offer to study the next level of a finished goal."),
      title: title,
      line: String(
        localized: "Starts where you finished.", table: "Session",
        comment: "Under the title of an offer to study the next level of a finished goal."))
  }
}

extension NextLevelOffer {
  /// What the offer is called wherever it shows: the story, Today and the Plan.
  var title: String {
    switch self {
    case .level(let level):
      String(
        localized: "Go deeper into \(level.title)", table: "Session",
        comment:
          "Title of the offer to study the next level of what the learner just finished. The argument is the goal's name, like \"Living on dividends\"."
      )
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
