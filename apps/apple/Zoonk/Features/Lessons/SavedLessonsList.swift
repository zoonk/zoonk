import SwiftUI

/// Newest save first, the lessons that open, then those that can't anymore. A row whose bookmark
/// the learner tapped keeps its place until they leave the page.
struct SavedLessonsList: View {
  @Environment(SavedLessonsStore.self) private var store
  @Environment(CompletedLessonsStore.self) private var completed
  @Environment(SaveVisit<LessonSaveTarget>.self) private var visit
  @State private var shownCount = Self.pageSize

  let goalId: String
  let header: LessonsHeader
  /// The page's, so a row removed here stays put when the learner looks at the other tab and back.
  @Binding var kept: KeptRows<SavedLesson>

  private static let pageSize = 50

  var body: some View {
    let lessons = store.lessons(goalId: goalId)
    let finished = completed.lessons(CompletedLessonsQuery(goalId: goalId))

    PaneBeside(
      isAvailable: finished.value?.filter != nil, paneEdge: .trailing,
      primaryShare: LessonsScreen.listShare
    ) {
      Color.clear
    } content: { _ in
      content(lessons)
    }
    .loads(lessons)
    .loads(finished, refreshable: false)
  }

  @ViewBuilder
  private func content(_ lessons: Resource<[SavedLesson]>) -> some View {
    switch lessons.state {
    case .loaded(let read):
      let (open, gone) = kept.sections(read, available: \.available) {
        store.saves.isSaved($0.lessonId, server: true)
      }

      if open.isEmpty, gone.isEmpty {
        NothingSaved(goalId: goalId, header: header)
      } else {
        ZoonkList {
          Section {
            header
          }

          Section {
            ForEach(open.prefix(shownCount)) { lesson in
              SavedLessonRow(
                lesson: lesson, goalId: goalId,
                isListed: read.contains { $0.lessonId == lesson.lessonId }
              ) {
                kept.keep(lesson, shown: open)
              }
            }

            if open.count > shownCount {
              Button {
                shownCount += Self.pageSize
              } label: {
                Text(
                  "Show more", tableName: "SavedLessons",
                  comment:
                    "A button under a list that loads more of its rows.")
              }
            }
          }

          if !gone.isEmpty {
            Section {
              ForEach(gone) { lesson in
                UnavailableSaveRow(
                  title: lesson.title,
                  remove: Text(
                    "Remove", tableName: "SavedLessons",
                    comment: "[unsave] Removes a lesson from saved lessons."),
                  spoken: Text(
                    "Remove \(lesson.title) from saved lessons", tableName: "SavedLessons",
                    comment: "What screen readers say for Remove, naming the lesson.")
                ) {
                  visit.set(
                    false,
                    LessonSaveTarget(
                      lessonId: lesson.lessonId, title: lesson.title,
                      chapterTitle: lesson.chapterTitle),
                    goalId: goalId, in: store.saves)
                } detail: {
                  EmptyView()
                }
              }
            } header: {
              SectionTitle(
                Text(
                  "No longer available", tableName: "SavedLessons"))
            }
          }
        }
        .lonePage()
      }
    case .failed(let error):
      PracticeLoadFailureView(error: error, reports: nil) {
        Task { await lessons.refresh() }
      }
    case .empty, .idle, .loading:
      ProgressView()
        .lonePage()
    }
  }
}

/// Main's `NothingSaved`: the one thing to do, over where saving happens, drawn.
private struct NothingSaved: View {
  @Environment(CompletedLessonsStore.self) private var completed

  let goalId: String
  let header: LessonsHeader

  var body: some View {
    let finished = completed.lessons(CompletedLessonsQuery(goalId: goalId))

    ZoonkList {
      Section {
        header
      }

      Section {
        Text(
          "Tap the bookmark in any lesson.", tableName: "SavedLessons",
          comment:
            "On Your lessons' Saved tab while nothing is saved, over a drawing of a lesson's top bar with its bookmark ringed."
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }

      Section {
        BookmarkHint(title: finished.value?.lessons.first?.title)
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
      }
    }
  }
}

/// A lesson's top bar, drawn small with its bookmark ringed, shows where saving happens.
private struct BookmarkHint: View {
  let title: String?

  @ScaledMetric(relativeTo: .body) private var ring = 36.0

  var body: some View {
    let card = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    VStack(spacing: 0) {
      HStack(spacing: 12) {
        Image(systemName: "xmark")
          .foregroundStyle(.mutedForeground)

        Text(title ?? "")
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .lineLimit(1)
          .frame(maxWidth: .infinity)

        Image(systemName: "bookmark")
          .foregroundStyle(.energy)
          .frame(width: ring, height: ring)
          .background(Color.energy.opacity(0.15), in: .circle)
          .overlay(Circle().strokeBorder(Color.energy.opacity(0.4), lineWidth: 2))

        Image(systemName: "ellipsis")
          .foregroundStyle(.mutedForeground)
      }
      .typeStyle(.rowTitle)
      .padding(.horizontal, 16)
      .frame(minHeight: 56)

      Divider()

      Canvas { context, size in
        for (index, share) in [0.66, 0.92, 0.8, 0.5].enumerated() {
          context.fill(
            Path(
              roundedRect: CGRect(
                x: 0, y: Double(index) * 20, width: size.width * share, height: 8),
              cornerRadius: 4),
            with: .color(.surface3))
        }
      }
      .frame(height: 68)
      .padding(20)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .frame(maxWidth: 448)
    .overlay(card.strokeBorder(Color.border))
    .accessibilityHidden(true)
  }
}

/// Opens the lesson; its bookmark takes it out and back, the row staying where it is.
private struct SavedLessonRow: View {
  @Environment(AppRouter.self) private var router

  let lesson: SavedLesson
  let goalId: String
  /// The last read lists it: a row kept after its removal isn't.
  let isListed: Bool
  let keep: () -> Void

  var body: some View {
    Button {
      router.open(.lesson(lessonId: lesson.lessonId))
    } label: {
      LessonRowLabel(title: lesson.title, chapter: lesson.chapterTitle)
    }
    .savesLesson(
      LessonSaveTarget(
        lessonId: lesson.lessonId, title: lesson.title, chapterTitle: lesson.chapterTitle),
      goalId: goalId, server: isListed, keep: keep)
  }
}

struct LessonRowLabel: View {
  let title: String
  let chapter: String?
  var finishedOn: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(title)
        .foregroundStyle(.primary)
      let date = finishedOn.map { PlanDate.format($0, .row, today: $0, year: .always) }
      let detail = [date, chapter].compactMap { $0 }.joined(separator: " · ")
      if !detail.isEmpty {
        Text(detail)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
