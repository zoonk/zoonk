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

extension View {
  /// Main's `ReadyLessonsSheet`: the lessons ready to play now, searchable, a page at a time. A tap
  /// closes the sheet and plays the lesson.
  func readyLessons(isPresented: Binding<Bool>, tried: TriedLesson) -> some View {
    modifier(ReadyLessonsPresenter(isPresented: isPresented, tried: tried))
  }
}

private struct ReadyLessonsPresenter: ViewModifier {
  @Binding var isPresented: Bool
  let tried: TriedLesson

  @Environment(AppRouter.self) private var router
  /// Opened once the sheet is gone, so the lesson's cover never meets the sheet.
  @State private var picked: String?

  func body(content: Content) -> some View {
    content.sheet(isPresented: $isPresented, onDismiss: playPicked) {
      ReadyLessonsSheet(goalID: tried.goalID) { lesson in
        picked = lesson.lesson.id
        isPresented = false
      }
    }
  }

  private func playPicked() {
    guard let lessonID = picked else { return }
    picked = nil
    router.open(.lesson(lessonId: lessonID, tried: tried))
  }
}

private struct ReadyLessonsSheet: View {
  let goalID: String?
  let play: (ReadyLesson) -> Void

  @Environment(ReadyLessonsStore.self) private var store
  @Environment(\.dismiss) private var dismiss
  @State private var typed = ""
  /// What the list shows results for: the words typed once the learner pauses.
  @State private var searched = ""

  var body: some View {
    let query = ReadyLessonsQuery(goalID: goalID, search: searched)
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
      .sheetClose { dismiss() }
      .loads(lessons, refreshable: false)
    }
    .task(id: typed) {
      guard (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
      searched = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    }
    .presentationDetents([.large])
    .zoonkSheet()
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
private struct ReadyLessonRow: View {
  let item: ReadyLesson
  let play: () -> Void

  var body: some View {
    Button(action: play) {
      ListRow(
        Text(verbatim: item.course.title), description: Text(verbatim: item.lesson.title)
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

  @Environment(ReadyLessonsStore.self) private var store
  @State private var isOpen = false
  @ScaledMetric(relativeTo: .body) private var mark = 32.0

  var body: some View {
    let lessons = store.lessons(ReadyLessonsQuery())

    Group {
      if lessons.value?.lessons.isEmpty != true {
        Button {
          isOpen = true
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
        .readyLessons(isPresented: $isOpen, tried: .entry)
      }
    }
    .loads(lessons, refreshable: false)
  }
}

/// A wait's one way out: "Play a lesson now" opens the ready lessons, the goal's own course left
/// out. Hidden once the read finds none.
struct PlayLessonNowButton: View {
  let goalID: String

  @Environment(ReadyLessonsStore.self) private var store
  @State private var isOpen = false

  var body: some View {
    let lessons = store.lessons(ReadyLessonsQuery(goalID: goalID))

    Group {
      if lessons.value?.lessons.isEmpty != true {
        Button {
          isOpen = true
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
        .buttonStyle(.outline)
        .buttonSizing(.flexible)
        .readyLessons(isPresented: $isOpen, tried: .wait(goalId: goalID))
      }
    }
    .loads(lessons, refreshable: false)
  }
}
