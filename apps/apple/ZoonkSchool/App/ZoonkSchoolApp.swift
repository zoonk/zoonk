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
        .environment(dependencies.alarms)
        .zoonkStyles()
    }
    .backgroundTask(.urlSession(SignalWake.identifier)) {
      await dependencies.sendBeforeStopping()
    }
  }
}

/// The app for whoever is signed in, the way in, or the one message somebody opened by its link.
private struct SchoolWindow: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(\.scenePhase) private var scenePhase
  /// Gone once somebody is in: what a child tapped is never there for the next.
  @State private var flow: EnterFlow?
  /// Over whoever's app this is, and gone as it closes.
  @State private var message: LinkedMessage?
  /// The child whose report somebody asked for before they were in.
  @State private var reportToOpen: String?

  var body: some View {
    Group {
      if let flow {
        EnterScreen(flow: flow, close: leaveFlow)
          .id(ObjectIdentifier(flow))
      } else if let message {
        LinkedMessageScreen(message: message, close: closeMessage) { goPast(message, $0) }
          .id(ObjectIdentifier(message))
      } else if let person = sessions.current {
        // One person's screens are theirs alone: when a phone changes hands nothing of the first
        // one's is left to draw or to go back to.
        PersonApp(person: person, reportToOpen: $reportToOpen)
          .id(person.id)
      } else {
        Color(.background).ignoresSafeArea()
      }
    }
    .environment(\.imageLoader, dependencies.images)
    .environment(\.holdsSheetsWhileSending, true)
    .environment(\.lessonAudio, .recordings(dependencies.speech))
    .environment(dependencies.baseMaps)
    .onChange(of: sessions.authenticatedSession, initial: true) { _, session in
      dependencies.cache.followSession()
      // The way in that ended a session goes on with whoever comes next, such as a student's card.
      if session != nil { arrived() } else { offerWayIn() }
    }
    .onChange(of: sessions.isUnread) { offerWayIn() }
    .onChange(of: flow?.hasJoined) { if flow?.hasJoined == true { arrived() } }
    .onChange(of: scenePhase, initial: true) {
      switch scenePhase {
      case .active:
        dependencies.kept.forgetExpired()
        Task { await sessions.askAgain() }
        Task { await dependencies.student.lessons.load() }
      case .background: Task { await dependencies.finishSending() }
      default: break
      }
    }
    .task(id: SendsNow(session: sessions.authenticatedSession, isOpen: scenePhase == .active)) {
      if scenePhase == .active { await dependencies.sendWhileOpen() }
    }
    .task(id: sessions.authenticatedSession) { await dependencies.today.restore() }
    .onReconnect { Task { await dependencies.reconnect() } }
    .task(id: scenePhase) { if scenePhase == .active { await dependencies.clock.run() } }
    .onOpenURL(perform: open)
    .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { $0.webpageURL.map(open) }
    #if DEBUG
      .onAppear { StoredPerson.launched?.link.map(open) }
    #endif
  }

  /// Nil where there's nothing under the way in to go back to.
  private var leaveFlow: (() -> Void)? {
    guard sessions.current != nil || message != nil else { return nil }

    return {
      reportToOpen = nil
      show(nil)
    }
  }

  /// Nobody is in, once that's known.
  private func offerWayIn() {
    if sessions.current == nil, !sessions.isUnread, flow == nil, message == nil { show(newFlow()) }
  }

  /// Somebody is in. A message under the way in did its part.
  private func arrived() {
    if flow != nil { message = nil }
    show(nil)
  }

  private func closeMessage() {
    message = nil
    offerWayIn()
  }

  /// A card's square read by the phone's own camera, or a message the school sent. Either starts
  /// afresh, whatever was open.
  private func open(_ url: URL) {
    guard let link = SchoolLink(url) else { return }
    reportToOpen = nil

    switch link {
    case .card:
      message = nil
      enter { $0.open(link) }
    case .message(let held):
      message = LinkedMessage(held, client: dependencies.client)
      show(nil)
    }
  }

  /// Past the one message. Its family may be signed in here already; anybody else asks for a code.
  private func goPast(_ opened: LinkedMessage, _ way: LinkedMessage.Past) {
    let link = SchoolLink.message(opened.link.held)

    switch way {
    case .all(let schoolID, let report):
      reportToOpen = report
      let family = sessions.here.people.first { person in
        person.who.schools.contains { $0.isFamily && $0.id == schoolID }
      }

      if let family {
        message = nil
        sessions.open(school: schoolID, as: family)
      } else {
        enter { $0.open(link) }
      }
    case .ended:
      message = nil
      enter { $0.open(link) }
    case .gone:
      message = nil
      enter { $0.go(.familyAddress) }
    }
  }

  private func enter(_ begin: (EnterFlow) -> Void) {
    let flow = newFlow()
    show(flow)
    begin(flow)
  }

  /// One that's replaced drops what it asked, so a late answer signs nobody in.
  private func show(_ next: EnterFlow?) {
    if next !== flow { flow?.leave() }
    flow = next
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
