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
  /// Gone once somebody is in: what a child tapped is never there for the next.
  @State private var flow: EnterFlow?

  var body: some View {
    Group {
      if let flow {
        EnterScreen(flow: flow, close: sessions.current == nil ? nil : { self.flow = nil })
      } else if let person = sessions.current {
        // One person's screens are theirs alone: when a phone changes hands nothing of the first
        // one's is left to draw or to go back to.
        PersonApp(person: person)
          .id(person.id)
      } else {
        Color(.background).ignoresSafeArea()
      }
    }
    .environment(\.imageLoader, dependencies.images)
    .environment(dependencies.baseMaps)
    .onChange(of: sessions.authenticatedSession, initial: true) { _, session in
      dependencies.cache.followSession()
      flow = session == nil ? newFlow() : nil
    }
    .onChange(of: flow?.hasJoined) { if flow?.hasJoined == true { flow = nil } }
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
    .task(id: sessions.authenticatedSession) { await dependencies.today.restore() }
    .onReconnect { dependencies.waiting.send() }
    .task(id: scenePhase) { if scenePhase == .active { await dependencies.clock.run() } }
    .onOpenURL(perform: open)
    .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { $0.webpageURL.map(open) }
  }

  /// A card's square read by the phone's own camera. Every other address is the browser's: a
  /// message's opens in it with no code, as long as the app has no page for one message.
  private func open(_ url: URL) {
    guard case .card(let held) = SchoolLink(url) else { return }
    let flow = newFlow()
    flow.open(.card(held))
    self.flow = flow
  }

  private func newFlow() -> EnterFlow {
    EnterFlow(waysIn: dependencies.waysIn, sessions: sessions)
  }
}

/// Somebody signed in or the app came back: what waits goes at once.
private struct SendsNow: Equatable {
  let session: AuthenticatedSession?
  let isOpen: Bool
}
