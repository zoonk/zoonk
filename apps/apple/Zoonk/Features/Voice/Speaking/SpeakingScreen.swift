import SwiftUI

struct SpeakingScreen: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(LearnerSummaryStore.self) private var summary

  var body: some View {
    let title = String(localized: "Speaking practice", table: "Voice")
    if let goalId = summary.summary.value?.activeGoalID {
      let paper = voice.speakingPaper(goalId: goalId)
      if case .empty = paper.state {
        ExamScreen()
      } else {
        SpeakingPaperView(goalId: goalId, paper: paper).barTitleAfterHero(title)
      }
    } else {
      StateMessage {
        Label {
          Text("Speaking practice", tableName: "Voice")
        } icon: {
          Image(systemName: "mic")
        }
      } description: {
        Text(
          "Calls in the language you're learning, at your level.", tableName: "Voice",
          comment: "What speaking practice is, without a goal")
      }
      .lonePage()
      .barTitleAfterHero(title)
    }
  }
}

private struct SpeakingPaperView: View {
  @State private var start = SpeakingPaperStart()

  let goalId: String
  let paper: Resource<Components.Schemas.SpeakingPaper>

  var body: some View {
    content
      .loads(paper)
      .onDisappear { start.leave() }
  }

  @ViewBuilder
  private var content: some View {
    switch paper.state {
    case .idle, .loading:
      ProgressView()
    case .empty, .failed(.notFound):
      NotFoundView()
    case .failed:
      PageLoadFailure {
        Label {
          Text("Speaking practice didn't load", tableName: "Voice", comment: "Loading failed")
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await paper.refresh()
      }
    case .loaded(let value):
      list(value)
    }
  }

  private func list(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    PaneSplit(primaryShare: 0.55) {
      ZoonkList {
        exam(paper)
      }
    } secondary: {
      ZoonkList {
        tasks(paper)
      }
    } single: {
      ZoonkList {
        exam(paper)
        tasks(paper)
      }
    }
  }

  private func exam(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    Section {
      PageHeader(
        paper.title,
        facts: [
          String(
            localized: "\(paper.tasks.count) tasks", table: "Voice", locale: .appLanguage,
            comment: "How many tasks a speaking exam paper has, before how long it takes"),
          String(
            localized:
              "\(speakingTaskMinutes(min: paper.minutes.min, max: paper.minutes.max)) in the exam",
            table: "Voice",
            comment: "How long a speaking exam paper takes in the real exam, after its task count"),
        ])
    }
  }

  private func tasks(_ paper: Components.Schemas.SpeakingPaper) -> some View {
    SpeakingPaperSection(
      paper: paper, goalId: goalId, start: start,
      title: Text("Tasks", tableName: "Voice")
    ) { [resource = self.paper] in
      // The server's answer is the access now, even if the read after it fails; a later read (a
      // subscription bought) replaces it.
      resource.update { $0.locked() }
      await resource.refresh()
    }
  }
}

extension VoiceServices {
  /// Only on the learner's tap. `whileWriting` runs when its call must be written first: it starts
  /// once written.
  func startConversation(
    _ input: Components.Schemas.LanguageConversationStartInput,
    whileWriting: @escaping @MainActor () -> Void
  ) async -> MutationResult<Refusable<String>> {
    await cache.mutate { [liveCalls] identity in
      try await liveCalls.startOnceWritten(
        input, token: identity.bearerToken, whileWriting: whileWriting)
    }
  }

  /// Only on the learner's tap. Says so instead of waiting when the call isn't written.
  func startWrittenConversation(
    _ input: Components.Schemas.LanguageConversationStartInput
  ) async -> MutationResult<Written<Refusable<String>>> {
    await cache.mutate { [liveCalls] identity in
      try await liveCalls.start(input, token: identity.bearerToken)
    }
  }
}
