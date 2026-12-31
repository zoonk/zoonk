import SwiftUI

/// Main's Speaking exam: the tasks of the goal's speaking paper. A goal without one has Speaking.
struct SpeakingExamScreen: View {
  @Environment(VoiceServices.self) private var voice
  @State private var openTask: String?

  static let title = LocalizedStringResource(
    "Speaking exam", table: "Voice", comment: "Speaking tasks for this exam")

  var body: some View {
    ShownGoalPage { goal in
      let paper = voice.speakingPaper(goalId: goal.id)

      switch paper.state {
      case .empty, .failed(.notFound): SpeakingScreen()
      case .idle, .loading, .loaded, .failed: page(paper, goalId: goal.id)
      }
    }
  }

  private func page(
    _ paper: Resource<Components.Schemas.SpeakingPaper>, goalId: String
  ) -> some View {
    ZoonkList {
      Section { PageHeader(Self.title) }

      if let value = paper.value {
        SpeakingPaperSection(
          paper: value, goalId: goalId, title: Text(value.title), openTask: $openTask)
      } else if case .failed = paper.state {
        GoalLoadFailure { await paper.refresh() }
      } else {
        ProgressView()
      }
    }
    .loads(paper)
    .lonePage()
    .barTitleAfterHero(String(localized: Self.title))
  }
}
