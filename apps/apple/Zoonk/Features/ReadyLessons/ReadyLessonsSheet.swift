import SwiftUI

/// Where a ready lesson was opened, so its end leads back there: where a goal is typed, or a goal's
/// wait, whose lesson 1 the ending offers.
enum TriedLesson: Hashable {
  case entry
  case wait(goalId: String)

  var goalID: String? {
    if case .wait(let goalId) = self { goalId } else { nil }
  }
}

/// "Try a lesson" names the ready lessons everywhere: the start page's row and the sheet's title.
enum TryLessonWords {
  static var title: LocalizedStringResource {
    LocalizedStringResource(
      "Try a lesson", table: "Onboarding",
      comment:
        "Opens a list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course."
    )
  }
}

/// Main's `ReadyLessonsSheet`: the lessons ready to play now, searchable, a page at a time. A tap
/// closes it and plays the lesson. The window presents it (`AppSheet.readyLessons`), so it stays open
/// when the wait it was opened from ends.
struct ReadyLessonsSheet: View {
  let tried: TriedLesson

  @Environment(AppRouter.self) private var router
  @Environment(ReadyLessonsStore.self) private var store
  @State private var typed = ""
  /// What the list shows results for: the words typed once the learner pauses.
  @State private var searched = ""

  var body: some View {
    let query = ReadyLessonsQuery(goalID: tried.goalID, search: searched)
    let lessons = store.lessons(query)

    NavigationStack {
      ZoonkList {
        rows(lessons, query: query)
      }
      .searchable(
        text: $typed, placement: .navigationBarDrawer(displayMode: .always),
        prompt: Text(
          "Search lessons", tableName: "Onboarding",
          comment: "Placeholder of the search field over the lessons ready to play")
      )
      .navigationTitle(Text(TryLessonWords.title))
      .navigationSubtitle(
        Text(
          "These lessons are ready to play now, no waiting.", tableName: "Onboarding",
          comment: "Under the title of the lessons ready to play: none of them needs preparing")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { router.sheet = nil }
      .loads(lessons, refreshable: false)
    }
    .task(id: typed) {
      guard (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
      searched = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    }
    .presentationDetents([.large])
    .closesOnNavigation()
  }

  private func play(_ item: ReadyLesson) {
    router.sheet = nil
    router.open(.lesson(lessonId: item.lesson.id, tried: tried))
  }

  @ViewBuilder
  private func rows(_ lessons: Resource<ReadyLessonsPage>, query: ReadyLessonsQuery) -> some View {
    switch lessons.state {
    case .loaded(let page):
      Section {
        ForEach(page.lessons, id: \.lesson.id) { item in
          ReadyLessonRow(item: item) { play(item) }
        }

        if let cursor = page.nextCursor {
          NextPageRow(failure: store.loadMoreFailures[query]) {
            await store.loadMore(query)
          }
          .task(id: NextPageTrigger(cursor: cursor, isRefreshing: lessons.isRefreshing)) {
            guard !lessons.isRefreshing else { return }
            await store.loadMore(query)
          }
        }
      }
    case .empty:
      ContentUnavailableView.search(text: query.search)
    case .failed:
      PageLoadFailure {
        Text(
          "We couldn’t load the lessons", tableName: "Onboarding",
          comment: "The lessons ready to play failed to load")
      } retry: {
        await lessons.refresh()
      }
    case .idle, .loading:
      Section {
        ForEach(0..<6, id: \.self) { _ in
          ListRow(Text(verbatim: "Course title"), description: Text(verbatim: "Lesson title")) {
            RowSymbol("book")
          }
          .redacted(reason: .placeholder)
          .accessibilityHidden(true)
        }
      }
    }
  }
}

/// Main's `ReadyLessonRow`: the kind's mark, the course with its lesson under it and a play mark.
/// The whole row plays.
struct ReadyLessonRow: View {
  let item: ReadyLesson
  let play: () -> Void

  var body: some View {
    Button(action: play) {
      ListRow(
        Text(withSigns: item.course.title), description: Text(withSigns: item.lesson.title)
      ) {
        RowSymbol(Self.symbol(item.kind))
      } trailing: {
        Image(systemName: "play")
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .accessibilityHidden(true)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }

  /// The same marks as main's: a language, an exam, a subject.
  static func symbol(_ kind: ReadyLesson.KindPayload) -> String {
    switch kind {
    case .language: "translate"
    case .exam: "graduationcap"
    case .learn, .unrecognized: "book"
    }
  }
}

/// The start page's "Try a lesson": one row between the goal box and the examples that opens the
/// ready lessons. Hidden when the app's language has none.
struct TryLessonCard: View {
  var isDisabled = false

  @Environment(AppRouter.self) private var router
  @Environment(ReadyLessonsStore.self) private var store
  @ScaledMetric(relativeTo: .body) private var mark = 32.0

  var body: some View {
    let lessons = store.lessons(ReadyLessonsQuery())

    Group {
      if lessons.state != .empty {
        Button {
          router.present(.readyLessons(.entry))
        } label: {
          HStack(spacing: 12) {
            Image(systemName: "play")
              .typeStyle(.meta)
              .frame(width: mark, height: mark)
              .overlay(Circle().strokeBorder(Color.border))
              .accessibilityHidden(true)

            Text(TryLessonWords.title)
              .typeStyle(.rowTitle)
              .foregroundStyle(Color(.foreground))
              .frame(maxWidth: .infinity, alignment: .leading)

            DisclosureChevron()
          }
          .padding(12)
          .contentShape(.rect)
          .panel()
        }
        .buttonStyle(.plain)
        .disabled(isDisabled)
      }
    }
    .loads(lessons, refreshable: false)
  }
}

/// A wait's one way out: "Play a lesson now" opens the ready lessons, the goal's own course left
/// out. Hidden once the read finds none.
struct PlayLessonNowButton: View {
  let goalID: String
  /// Beside a limit's way on: what a guest can still play while their own lesson needs an account.
  var isQuiet = false

  @Environment(AppRouter.self) private var router
  @Environment(ReadyLessonsStore.self) private var store

  var body: some View {
    let lessons = store.lessons(ReadyLessonsQuery(goalID: goalID))

    Group {
      if lessons.state == .empty {
        EmptyView()
      } else if isQuiet {
        button.quietAction()
      } else {
        button
          .buttonStyle(.outline)
          .buttonSizing(.flexible)
      }
    }
    .loads(lessons, refreshable: false)
  }

  private var button: some View {
    Button {
      router.present(.readyLessons(.wait(goalId: goalID)))
    } label: {
      Label {
        Text(
          "Play a lesson now", tableName: "Onboarding",
          comment:
            "On a wait for the learner's own lesson: opens lessons that are ready to play at once"
        )
      } icon: {
        Image(systemName: "play")
      }
    }
  }
}
