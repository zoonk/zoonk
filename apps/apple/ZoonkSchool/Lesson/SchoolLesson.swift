import SwiftUI

/// The task that plays a lesson a class was given.
struct SchoolLesson: SchoolPage {
  let assignmentID: String

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .lesson }
  var screen: some View { SchoolLessonTask(assignmentID: assignmentID) }
}

private struct SchoolLessonTask: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let assignmentID: String

  var body: some View {
    let read = dependencies.student.work[assignmentID]

    // What they answered here before goes in with the lesson.
    if let work = read.value, dependencies.student.lessons.isLoaded {
      SchoolLessonScreen(work: work, student: dependencies.student)
        .id(work)
    } else {
      StudyNotRead(read: read) {
        LocalizedStringResource("This lesson isn’t here", table: "Study")
      }
    }
  }
}
