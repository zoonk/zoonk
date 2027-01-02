import SwiftUI
import ZoonkSchoolsAPI

/// A lesson the class hasn't opened yet, which has no page until a press opens it for everyone.
struct UnopenedLesson: Hashable {
  let classSubjectID: String
  let courseID: String
  let lessonID: String
}

extension StudentItem {
  /// Where a press on it leads.
  enum Opening: Hashable {
    case lesson(String)
    case practice(String)
    case readAloud(String)
    case results(String)
    case test(String)
    case unopened(UnopenedLesson)
    /// Something to hand in, or their teacher's words about what they did.
    case work(String)
  }

  var opening: Opening {
    switch opens {
    case .DayItemOpensResultsOf(let opens): .results(opens.resultsOf)
    case .DayItemOpensAssignmentId(let opens): opening(opens.assignmentId)
    case .DayItemOpensClassSubjectIdCourseIdLessonId(let opens):
      .unopened(
        UnopenedLesson(
          classSubjectID: opens.classSubjectId, courseID: opens.courseId,
          lessonID: opens.lessonId))
    }
  }

  private func opening(_ assignmentID: String) -> Opening {
    switch kind {
    case .test: .test(assignmentID)
    case _ where hasWords: .work(assignmentID)
    case .file, .writing: .work(assignmentID)
    case .readAloud: .readAloud(assignmentID)
    case .practice: .practice(assignmentID)
    default: .lesson(assignmentID)
    }
  }
}

/// Opens what a list of things to do holds. The page keeps it and ends it with its visit.
@MainActor
@Observable
final class ItemOpener {
  private let change = OneChange()
  /// The item last asked for, by its key.
  private var asked: String?

  func isOpening(_ item: StudentItem) -> Bool { change.running == item.key }
  func hasFailed(_ item: StudentItem) -> Bool { change.problem != nil && asked == item.key }
  var failed: Bool { change.problem != nil }

  func open(_ item: StudentItem, in student: StudentStore, _ router: SchoolRouter) {
    switch item.opening {
    case .lesson(let id): router.open(SchoolLesson(assignmentID: id))
    case .practice(let id): router.open(PracticePage(assignmentID: id))
    case .readAloud(let id): router.open(ReadAloudPage(assignmentID: id))
    case .results(let id): router.open(TestResultPage(assignmentID: id, title: item.title))
    case .test(let id): router.open(OwnTestPage(assignmentID: id))
    case .work(let id): router.open(OwnWorkPage(assignmentID: id, title: item.title))
    case .unopened(let lesson):
      asked = item.key
      change.run(item.key, lesson) {
        await student.openLesson(lesson, key: $0)
      } then: {
        router.open(SchoolLesson(assignmentID: $0))
      }
    }
  }

  func leave() { change.leave() }
}

/// Begins something, or goes on with what was begun.
struct StartButton: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let item: StudentItem
  let opener: ItemOpener

  var body: some View {
    BusyButton(isBusy: opener.isOpening(item)) {
      opener.open(item, in: dependencies.student, router)
    } label: {
      if item.isStarted {
        Text(
          "Continue", tableName: "Study", comment: "Goes on with work already begun.")
      } else if item.hasWords {
        Text(
          "See it", tableName: "Study",
          comment:
            "[see-work] Opens work that came back from their teacher, with what the teacher wrote.")
      } else {
        StartLabel()
      }
    }
  }
}

struct StartLabel: View {
  static let words = Text(
    "Start", tableName: "Study",
    comment: "[start-button] Begins a lesson, a practice or a task.")

  var body: some View { Self.words }
}

/// Under what was pressed, when it didn't go through.
struct NotSavedLine: View {
  static let words = LocalizedStringResource("That didn’t save. Try again.", table: "Study")

  var body: some View {
    FailureLine(message: Self.words)
      .typeStyle(.body)
  }
}
