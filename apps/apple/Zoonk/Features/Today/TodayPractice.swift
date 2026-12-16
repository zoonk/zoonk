import SwiftUI

/// Beside the title the count stands alone, as main's; under the words, where it reads as a line
/// of its own, it says what it counts.
private struct MistakesCount: View {
  let ready: Int

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    let phrase = Text(
      "Fix \(ready) mistakes", tableName: "Today",
      comment: "Mistakes to fix: a step of the day, or how many the notebook has ready")

    if isStacked {
      phrase
        .typeStyle(.meta)
    } else {
      Text(ready, format: .number)
        .accessibilityLabel(phrase)
    }
  }
}

struct TodayPracticeSection: View {
  @Environment(ExamStore.self) private var exam
  @Environment(LearnerSummaryStore.self) private var learner

  let goalID: String?
  var language: LanguageTodayView?
  var mockIsNext = false

  var body: some View {
    let places = learner.summary.value?.places

    PageSection {
      if let goalID, places?.exam == true, !mockIsNext {
        TodayMockRow(options: exam.mockOptions(goalId: goalID))
      }

      if places?.speaking == true {
        PageLink(route: .speaking) {
          ListRow(Text(AppTab.speaking.title)) {
            RowSymbol(AppTab.speaking.systemImage)
          } trailing: {
            if let seconds = places?.callSecondsLeft {
              callTimeLeft(seconds: seconds)
            }
          }
        }
      }

      if goalID != nil || (places?.readyMistakes ?? 0) > 0 {
        PageLink(route: .mistakes) {
          ListRow(
            Text("Mistakes notebook", tableName: "Today", comment: "Opens the mistakes notebook")
          ) {
            RowSymbol(LearnKind.mistakes.systemImage)
          } trailing: {
            if let ready = places?.readyMistakes, ready > 0 {
              MistakesCount(ready: ready)
            }
          }
        }
      }

      if places?.lessons == true {
        PageLink(route: .lessons()) {
          ListRow(
            Text(
              "Your lessons", tableName: "Today",
              comment: "Opens the page of the lessons the learner finished or saved")
          ) {
            Image(systemName: AppTab.lessons.systemImage)
          } trailing: {
            EmptyView()
          }
        }
      }
    } header: {
      SectionTitle(Text("Practice anytime", tableName: "Today", comment: "Practice section header"))
    }
  }
}

struct TodayLanguagePracticeSection: View {
  @Environment(AppRouter.self) private var router

  let view: TodayView
  let language: LanguageTodayView?

  var body: some View {
    if let pronunciation = language?.pronunciation {
      notice(
        summary: Text(
          "Say \(pronunciation.count) words again", tableName: "Today",
          comment: "Mispronounced words due to be said again today"),
        mark: .symbol("mic"),
        action: Text(
          "Say them", tableName: "Today",
          comment: "Opens the words to say aloud again; \"them\" is the words")
      ) {
        router.open(.pronunciation(goalId: view.goal.id))
      }
    }
  }

  private func notice(
    summary: Text, mark: SuggestionMark.Kind, action: Text, open: @escaping () -> Void
  ) -> some View {
    Section {
      SuggestionLine {
        SuggestionMark(kind: mark)
      } summary: {
        summary
      } action: {
        Button(action: open) {
          action
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }
      .listRowSeparator(.hidden)
    }
  }
}

/// Main's `MockEntryRow`: a running mock first, and no row once the exam offers none.
private struct TodayMockRow: View {
  @Environment(AppRouter.self) private var router

  let options: Resource<MockOptions>

  var body: some View {
    let value = options.value

    if value?.offersMock != false {
      row(value)
        .loads(options, refreshable: false)
    }
  }

  @ViewBuilder
  private func row(_ value: MockOptions?) -> some View {
    if let running = value?.running {
      Button {
        router.open(.mock(blockId: running.id))
      } label: {
        label(Text("Continue your mock exam", tableName: "Today", comment: "A running mock"))
          .paddedAsDividedRow()
      }
      .tint(.primary)
      .padsItselfAsDividedRow()
    } else {
      NavigationLink(value: AppRoute.mockChooser) {
        label(Text("Take a mock exam", tableName: "Today", comment: "Opens the mock chooser"))
      }
    }
  }

  private func label(_ title: Text) -> some View {
    ListRow(title) {
      Image(systemName: LearnKind.mock.systemImage)
    } trailing: {
      EmptyView()
    }
  }
}

struct SpeakingPracticeRow: View {
  var body: some View {
    ListRow(
      Text(
        "Exam-style speaking", tableName: "Today",
        comment: "Opens the exam's speaking tasks")
    ) {
      Image(systemName: "mic")
    } trailing: {
      EmptyView()
    }
  }
}
