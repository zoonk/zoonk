import SwiftUI

/// Where a lesson to try was opened, so its end leads back there: where a goal is typed, or a goal's
/// wait, whose lesson 1 the ending offers.
enum TriedLesson: Hashable {
  case entry
  case wait(goalId: String)

  var goalID: String? {
    if case .wait(let goalId) = self { goalId } else { nil }
  }
}

/// Main's `SampleLessonRows`: the kind's mark, the course with its lesson under it, the minutes and
/// a play mark. The whole row plays. `play` starts it on a screen that saves something first (the
/// goal's choice); `playing` is the one on its way.
struct SampleLessonRows: View {
  let lessons: [SampleLesson]
  let tried: TriedLesson
  var play: ((String) -> Void)?
  var playing: String?

  @Environment(AppRouter.self) private var router

  var body: some View {
    ForEach(lessons, id: \.lesson.id) { item in
      Button {
        if let play {
          play(item.lesson.id)
        } else {
          router.open(.lesson(lessonId: item.lesson.id, tried: tried))
        }
      } label: {
        ListRow(
          Text(verbatim: item.course.title), description: Text(verbatim: item.lesson.title)
        ) {
          RowSymbol(Self.symbol(item.kind))
        } trailing: {
          HStack(spacing: 12) {
            Text(verbatim: studyDuration(minutes: item.lesson.minutes))

            if playing == item.lesson.id {
              ProgressView()
                .controlSize(.small)
            } else {
              Image(systemName: "play")
                .typeStyle(.rowTitle)
                .foregroundStyle(Color(.foreground))
                .accessibilityHidden(true)
            }
          }
        }
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityBusy(playing == item.lesson.id)
    }
  }

  /// The same marks as main's: a language, an exam, a subject.
  static func symbol(_ kind: SampleLesson.KindPayload) -> String {
    switch kind {
    case .language: "translate"
    case .exam: "graduationcap"
    case .learn, .unrecognized: "book"
    }
  }
}

/// Main's `SampleLessons`: "Try a lesson" over the rows. With no lesson to show, nothing is drawn.
/// A goal's wait shows the goal's own list.
struct SampleLessonsSection: View {
  let tried: TriedLesson
  /// The choice's: a lesson in the language the goal is about isn't offered.
  var exceptLanguage: String?
  var play: ((String) -> Void)?
  var playing: String?

  @Environment(SampleLessonsStore.self) private var store

  var body: some View {
    let lessons =
      tried.goalID == nil
      ? store.shown(exceptLanguage: exceptLanguage) : store.shown(goalID: tried.goalID)

    if !lessons.isEmpty {
      Section {
        SampleLessonRows(lessons: lessons, tried: tried, play: play, playing: playing)
      } header: {
        SectionTitle(Text(TryLessonWords.title))
      }
    }
  }
}

extension View {
  /// For a screen that may show lessons to try: a section with none draws nothing, so it can't read
  /// them itself. A goal's wait reads the goal's own list.
  func loadsSampleLessons(goalID: String? = nil) -> some View {
    modifier(SampleLessonsLoading(goalID: goalID))
  }
}

private struct SampleLessonsLoading: ViewModifier {
  let goalID: String?

  @Environment(SampleLessonsStore.self) private var store

  func body(content: Content) -> some View {
    content.loads(store.lessons(goalID: goalID), refreshable: false)
  }
}
