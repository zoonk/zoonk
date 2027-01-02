import SwiftUI

/// What a school's app draws around the lesson the shared player plays.
@MainActor
struct LessonAppViews {
  let store: LessonPlayerStore
  let signing: SigningChoice
  let assignmentID: String

  /// An answer in the student's own words, which their teacher reads next.
  nonisolated static var waitingVerdict: LessonVerdict? {
    LessonVerdict(
      title: LocalizedStringResource(
        "Your teacher will read this", table: "Lesson",
        comment:
          "Verdict in a school, on an answer in the student's own words: their teacher reads it next. Said as good news, to a child."
      ), tone: .neutral, name: "forTeacher")
  }

  /// The end keeps the lesson's bar, and its page has the lesson's own name as its title.
  var endIsStory: Bool { false }
  var endShowsTitle: Bool { true }
  var savesLessons: Bool { false }
  var unwrittenHasTitle: Bool { false }

  func saveButton(for lesson: PlayableLesson) -> some View { EmptyView() }
  func reportItem(for step: LessonStep) -> some View { SigningItem(choice: signing) }

  func refused(_ refusal: LessonRunRefusal, retry: @escaping () -> Void) -> some View {
    SchoolLessonUnavailable(refusal: refusal, retry: retry)
  }

  func sessionRequired(_ outline: LessonOutline?) -> some View {
    SchoolLessonUnavailable(refusal: .notFound) {}
  }

  var setupRequired: some View { PageLoading() }
  func notWritten(_ outline: LessonOutline) -> some View { PageLoading() }

  func end(
    _ completion: LessonPlayerState.Completion, state: LessonPlayerState,
    finish: @escaping () -> Void, close: @escaping () -> Void
  ) -> some View {
    SchoolLessonEnd(
      assignmentID: assignmentID, title: store.lesson?.title ?? "",
      isHeard: store.lesson?.steps.contains(where: \.isHeard) == true, completion: completion,
      finish: finish, close: close)
  }

  func leave(_ dismiss: DismissAction) { dismiss() }
}

extension View {
  func lessonOptions<Items: View>(
    _ app: LessonAppViews, isShown: Bool, isCompleted: Bool, label: Text,
    @ViewBuilder items: () -> Items
  ) -> some View {
    signButton(app.signing)
      .taskAction { RaisedHand() }
      .taskOptions(isShown: isShown, label: label, items)
  }

  func lessonSaves(_ app: LessonAppViews) -> some View { self }
}

private struct SchoolLessonUnavailable: View {
  @Environment(\.dismiss) private var dismiss

  let refusal: LessonRunRefusal
  let retry: () -> Void

  private var isGone: Bool { refusal == .notFound }

  var body: some View {
    GateScreen(
      title: isGone
        ? Text("This lesson isn’t here", tableName: "Study")
        : Text("We couldn’t open this lesson", tableName: "Player"),
      symbol: "exclamationmark.circle"
    ) {
      EmptyView()
    }
    .bottomBar {
      if isGone {
        Button {
          dismiss()
        } label: {
          Text(SchoolPlace.today.title)
        }
        .buttonStyle(.mainAction)
      } else {
        Button(action: retry) {
          Text("Try again", tableName: "Player")
        }
        .buttonStyle(.mainAction)
      }
    }
  }
}
