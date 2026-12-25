import SwiftUI

/// The task that plays a lesson a class was given.
struct SchoolLesson: SchoolPage {
  let given: GivenLesson

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .lesson }
  var screen: some View { SchoolLessonTask(given: given) }
}

private struct SchoolLessonTask: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let given: GivenLesson

  var body: some View {
    SchoolLessonScreen(given: given, client: dependencies.client, cache: dependencies.cache)
  }
}
