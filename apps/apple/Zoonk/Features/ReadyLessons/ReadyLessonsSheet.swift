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
  @Environment(SettingsStore.self) private var settings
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
    // It can open before the page has read what's left.
    .onChange(of: ReadyLessonsLeft(settings.allowance.value).limit != nil) { _, hasNoneLeft in
      if hasNoneLeft { router.sheet = nil }
    }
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

/// What the learner can still play of the ready lessons.
struct ReadyLessonsLeft {
  let allowance: Allowance?
  let limit: HelpLimit?
  let unfinished: PlanAllowance.UnfinishedLesson?

  init(_ read: PlanAllowance?, at now: Date = .now) {
    let shown = read?.items?.shown(.lessonStart, guests: true)
    limit = shown?.limit.flatMap { $0.isOpen(at: now) ? nil : $0 }
    allowance = shown?.limit == nil ? shown?.allowance : nil
    unfinished = read?.unfinishedLesson
  }

  var playsAny: Bool { limit == nil || unfinished != nil }
}

/// Main's `useReadyLessons`: draws a screen's offer of the ready lessons for what the learner has
/// left, and nothing where the app's language has none.
private struct ReadyLessonsOffer<Content: View>: View {
  let query: ReadyLessonsQuery
  @ViewBuilder let content: (ReadyLessonsLeft) -> Content

  @Environment(ReadyLessonsStore.self) private var store
  @Environment(SettingsStore.self) private var settings

  var body: some View {
    let lessons = store.lessons(query)
    let read = settings.allowance.value

    Group {
      if lessons.state != .empty {
        OpeningClock(availableAt: ReadyLessonsLeft(read).limit?.availableAt) { now in
          content(ReadyLessonsLeft(read, at: now))
        }
      }
    }
    .loads(lessons, settings.allowance, refreshable: false)
  }
}

/// The way to play before any goal, where a goal is typed: the lesson they left, then "Try a
/// lesson", which opens the ready lessons, or at the learner's limit what gets them more.
struct TryLessonCard: View {
  var isDisabled = false

  @Environment(AppRouter.self) private var router
  @ScaledMetric(relativeTo: .body) private var mark = 32.0

  var body: some View {
    ReadyLessonsOffer(query: ReadyLessonsQuery()) { left in
      VStack(spacing: 8) {
        if let unfinished = left.unfinished {
          card(Text(verbatim: unfinished.title), share: unfinished.share) {
            router.open(.lesson(lessonId: unfinished.id, tried: .entry))
          }
        }

        if let limit = left.limit {
          LimitNotice(limit: limit, kind: limit.needsAccount ? nil : .lessons)
        } else {
          card(Text(TryLessonWords.title), allowance: left.allowance) {
            router.present(.readyLessons(.entry))
          }
        }
      }
    }
  }

  /// `share` is how much of a lesson they left is done.
  private func card(
    _ title: Text, share: Double? = nil, allowance: Allowance? = nil,
    action: @escaping () -> Void
  ) -> some View {
    Button(action: action) {
      HStack(spacing: 12) {
        playMark(share)
          .layoutPart(.mark, words: false)
          .accessibilityHidden(true)

        ViewThatFits(in: .horizontal) {
          HStack(spacing: 12) { words(title, allowance: allowance) }

          VStack(alignment: .leading, spacing: 4) { words(title, allowance: allowance) }
            .layoutStacks(allowance != nil)
        }

        DisclosureChevron()
      }
      .layoutRow(.listGroup)
      .layoutCard()
      .padding(12)
      .contentShape(.rect)
      .panel()
    }
    .buttonStyle(.plain)
    .disabled(isDisabled)
    .accessibilityValue(share.map(Self.said) ?? "")
  }

  private static func said(_ share: Double) -> String {
    String(
      localized: "\(goalProgressPercent(share)) done", table: "Onboarding", locale: .appLanguage,
      comment:
        "After the title of a lesson the learner left halfway: how much of it they did, such as “40% done”."
    )
  }

  @ViewBuilder
  private func playMark(_ share: Double?) -> some View {
    let play = Image(systemName: "play").typeStyle(.meta)

    if let share {
      GoalRing(share: share, size: mark) { play }
    } else {
      play
        .frame(width: mark, height: mark)
        .overlay(Circle().strokeBorder(Color.border))
    }
  }

  @ViewBuilder
  private func words(_ title: Text, allowance: Allowance?) -> some View {
    title
      .layoutPart(.label, text: title)
      .typeStyle(.rowTitle)
      .foregroundStyle(Color(.foreground))
      .frame(maxWidth: .infinity, alignment: .leading)

    if let allowance {
      let left = Text(verbatim: allowance.leftWords)

      HStack(spacing: 12) {
        AllowanceCells(allowance: allowance)
        left
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
      .fixedSize()
      .layoutPart(.value, text: left)
    }
  }
}

/// A wait's one way out: "Play a lesson now" opens the ready lessons, the goal's own course left
/// out. At the learner's limit it opens the lesson they left, and goes when there's none.
struct PlayLessonNowButton: View {
  let goalID: String
  /// Beside a limit's way on: what a guest can still play while their own lesson needs an account.
  var isQuiet = false

  @Environment(AppRouter.self) private var router

  var body: some View {
    ReadyLessonsOffer(query: ReadyLessonsQuery(goalID: goalID)) { left in
      let only = left.limit == nil ? nil : left.unfinished

      if !left.playsAny {
        EmptyView()
      } else if isQuiet {
        button(only).quietAction()
      } else {
        button(only)
          .buttonStyle(.outline)
          .buttonSizing(.flexible)
      }
    }
  }

  private func button(_ only: PlanAllowance.UnfinishedLesson?) -> some View {
    Button {
      let tried = TriedLesson.wait(goalId: goalID)

      if let only {
        router.open(.lesson(lessonId: only.id, tried: tried))
      } else {
        router.present(.readyLessons(tried))
      }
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
