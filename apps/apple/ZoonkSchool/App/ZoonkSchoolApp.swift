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
        .environment(dependencies.waiting)
        .zoonkStyles()
    }
    .backgroundTask(.urlSession(SignalWake.identifier)) {
      await dependencies.waiting.sendAll()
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
      switch scenePhase {
      case .active: Task { await sessions.askAgain() }
      case .background: Task { await dependencies.finishSending() }
      default: break
      }
    }
    .task(id: SendsNow(session: sessions.authenticatedSession, isOpen: scenePhase == .active)) {
      if scenePhase == .active { await dependencies.sendWhileOpen() }
    }
    .onReconnect { dependencies.waiting.send() }
  }
}

/// Somebody signed in or the app came back: what waits goes at once.
private struct SendsNow: Equatable {
  let session: AuthenticatedSession?
  let isOpen: Bool
}
