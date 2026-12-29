import SwiftUI

struct PracticeScreen: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PracticeStore.self) private var store

  var body: some View {
    let summary = learner.summary.value
    let page = store.practice(goalID: summary?.activeGoalID)
    ZoonkList {
      Section { PageHeader(AppTab.practice.title) }
      Section {
        switch page.state {
        case .loaded(let practice):
          PracticePlaces(practice: practice, showsMaps: summary?.places.mindMaps != false)
        case .failed, .empty:
          GoalLoadFailure { await page.refresh() }
        case .idle, .loading:
          ProgressView()
        }
      }
    }
    .loads(page)
    .lonePage()
    .barTitleAfterHero(String(localized: AppTab.practice.title))
    .onAppear { UsageAnalytics.track(.practiceViewed) }
  }
}

struct PracticePlaces: View {
  let practice: Components.Schemas.Practice
  let showsMaps: Bool

  var body: some View {
    PageLink(route: .mistakes) {
      ListRow(
        String(
          localized: "Mistakes notebook", table: "Home", comment: "Opens the mistakes notebook")
      ) {
        RowSymbol(LearnKind.mistakes.systemImage)
      } trailing: {
        count(practice.mistakes.value1.count)
      }
    }
    if let mock = practice.mock {
      PageLink(route: .mockChooser) {
        ListRow(Text(AppTab.mockExam.title)) {
          RowSymbol(LearnKind.mock.systemImage)
        } trailing: {
          Text(studyDuration(minutes: mock.minutes))
        }
      }
    }
    if let calls = practice.calls {
      PageLink(route: .speaking) {
        SpeakingPracticeRow(count: calls.value1.count)
      }
    }
    if let lessons = practice.lessons {
      PageLink(route: .lessons()) {
        ListRow(
          String(localized: "Your lessons", table: "Home", comment: "Opens the learner’s lessons")
        ) {
          RowSymbol(AppTab.lessons.systemImage)
        } trailing: {
          count(lessons.value1.count)
        }
      }
    }
    if showsMaps {
      PageLink(route: .mindMaps()) {
        ListRow(Text(AppTab.mindMaps.title)) {
          RowSymbol(AppTab.mindMaps.systemImage)
        } trailing: {
          count(practice.mindMaps.value1.count)
        }
      }
    }
  }

  @ViewBuilder private func count(_ count: Int) -> some View {
    if count > 0 { Text(count, format: .number) }
  }
}

struct LearnLanguagePracticeSection: View {
  @Environment(AppRouter.self) private var router

  let view: LearnView
  let language: LanguageTodayView?

  var body: some View {
    if let pronunciation = language?.pronunciation {
      Section {
        SuggestionLine {
          SuggestionMark(kind: .symbol("mic"))
        } summary: {
          Text(
            "Say \(pronunciation.count) words again", tableName: "Home",
            comment: "Mispronounced words due to be said again today")
        } action: {
          Button {
            router.open(.pronunciation(goalId: view.goal.id))
          } label: {
            Text(
              "Say them", tableName: "Home",
              comment: "Opens the words to say aloud again; \"them\" is the words")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        }
        .listRowSeparator(.hidden)
      }
    }
  }
}

struct SpeakingPracticeRow: View {
  var count = 0

  var body: some View {
    ListRow(Text(AppTab.speaking.title)) {
      RowSymbol(AppTab.speaking.systemImage)
    } trailing: {
      if count > 0 { Text(count, format: .number) }
    }
  }
}
