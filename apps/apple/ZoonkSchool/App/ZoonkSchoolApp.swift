import SwiftUI

@main
struct ZoonkSchoolApp: App {
  var body: some Scene {
    WindowGroup {
      SchoolHome()
        .zoonkStyles()
    }
  }
}

/// Where somebody lands before they've signed in to their school.
private struct SchoolHome: View {
  var body: some View {
    #if DEBUG
      if StoredLesson.isAsked {
        StoredLessonScreen()
      } else {
        mark
      }
    #else
      mark
    #endif
  }

  private var mark: some View {
    Text(verbatim: "Zoonk")
      .typeStyle(.pageTitle)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.background))
  }
}
