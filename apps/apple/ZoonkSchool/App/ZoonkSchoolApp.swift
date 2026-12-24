import SwiftUI

@main
struct ZoonkSchoolApp: App {
  @State private var dependencies: SchoolDependencies

  init() {
    #if DEBUG
      let dependencies = StoredPerson.launched?.dependencies() ?? .live()
    #else
      let dependencies = SchoolDependencies.live()
    #endif

    _dependencies = State(initialValue: dependencies)
  }

  var body: some Scene {
    WindowGroup {
      SchoolWindow()
        .environment(dependencies)
        .environment(dependencies.sessions)
        .zoonkStyles()
    }
  }
}

/// The app for whoever is signed in, or the way in.
private struct SchoolWindow: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(\.scenePhase) private var scenePhase

  var body: some View {
    Group {
      if let person = sessions.current {
        // One person's screens are theirs alone: when a phone changes hands nothing of the first
        // one's is left to draw or to go back to.
        PersonApp(person: person)
          .id(person.id)
      } else {
        SignedOutScreen()
      }
    }
    .onChange(of: sessions.authenticatedSession) { dependencies.cache.followSession() }
    .onChange(of: scenePhase, initial: true) {
      if scenePhase == .active { Task { await sessions.askAgain() } }
    }
  }
}
