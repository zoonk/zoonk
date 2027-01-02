import Observation
import SwiftUI

typealias SchoolCache = SessionCache<SchoolSessions>

/// A kind of change that waits, with what's said of one the school turned down.
protocol SchoolWaitingKind: WaitingKind {
  func refusedWords(_ label: String) -> LocalizedStringResource
}

/// Everything that lives as long as the app, wired once.
@MainActor
@Observable
final class SchoolDependencies {
  let sessions: SchoolSessions
  let cache: SchoolCache
  let client: SchoolsClient
  /// What this device holds for a room with no signal.
  let kept: KeptThings
  let waiting: WaitingChanges
  let waitingKinds: [any SchoolWaitingKind]
  let waysIn: LiveWaysIn
  let images: ImageLoader
  /// A lesson's recordings. Nothing a student writes is sent to be voiced.
  let speech: SpeechPlayer
  let clock: SchoolClock
  let today: TodayStore
  let teacher: TeacherStores
  let student: StudentStore
  let testAnswers: SchoolTestAnswers
  let drafts: OwnDrafts
  let baseMaps: BaseMapStore
  let schoolFiles: SchoolFiles
  let family: FamilyStore
  let familyMessages: FamilyMessages
  let talks: TalksStore
  let alarms: Alarms
  let papers = PaperFiles()

  init(
    client: SchoolsClient, people: any PeopleHereStoring, files: any KeptFiles,
    clock: SchoolClock = SchoolClock(),
    fetch: @escaping ImageLoader.Fetch = { try await URLSession.shared.data(for: $0) }
  ) {
    let sessions = SchoolSessions(api: LiveSchoolSessionAPI(client: client), store: people)
    self.client = client
    self.sessions = sessions
    cache = SchoolCache(session: sessions)
    kept = KeptThings(files: files)
    // Each part of the app adds its kind of change here.
    let teacherKinds = TeacherKinds(client: client)
    let testAnswers = LiveOwnTestAPI.answers(client)
    self.testAnswers = testAnswers
    waitingKinds = teacherKinds.all + [testAnswers]
    waiting = WaitingChanges(kinds: waitingKinds, kept: kept, sessions: sessions)
    waysIn = LiveWaysIn(client: client)
    images = ImageLoader(apiBaseURL: client.baseURL, fetch: fetch)
    speech = SpeechPlayer(
      clips: SpeechClips(token: { nil }, clip: { _, _, _, _ in throw APIError.unavailable }),
      files: VoiceFileCache(apiURL: client.baseURL))
    self.clock = clock
    today = TodayStore(client: client, cache: cache, kept: kept, clock: clock)
    teacher = TeacherStores(
      client: client, cache: cache, kept: kept, waiting: waiting, today: today,
      kinds: teacherKinds, clock: clock)
    let student = StudentStore(client: client, cache: cache, kept: kept)
    family = FamilyStore(client: client, cache: cache)
    familyMessages = FamilyMessages(client: client, cache: cache)
    talks = TalksStore(client: client, cache: cache)
    alarms = Alarms(client: client, cache: cache)
    drafts = OwnDrafts(kept: kept, sessions: sessions)
    self.student = student
    let schoolFiles = SchoolFiles(client: client, sessions: sessions)
    self.schoolFiles = schoolFiles
    let maps = BaseMapStore(client: client, cache: cache)
    baseMaps = maps
    client.baseMaps.connect { await maps.load($0) }
    sessions.whenLeft { [papers] _ in
      student.forget()
      schoolFiles.forgetAll()
      papers.forget()
    }
    papers.forget()
    // What was only read here goes however its person left, one whose time ran out while the app was
    // closed too.
    let forgetCopies = { [kept, unowned sessions] in
      // Everybody would look gone.
      guard !sessions.isUnread else { return }
      kept.forgetCopies(exceptOf: Set(sessions.here.people.map(\.ownerID)))
    }
    sessions.whenLeft { _ in forgetCopies() }
    sessions.whenLeft { [today, teacher] _ in
      today.questions.forget()
      teacher.paths.forget()
    }
    forgetCopies()
  }

  static func live() -> SchoolDependencies {
    let dependencies = SchoolDependencies(
      client: .live(baseURL: apiBaseURL), people: KeychainPeople(), files: SealedFolder.live)
    let wake = SignalWake(asking: apiBaseURL) { [weak dependencies] in
      await dependencies?.sendBeforeStopping()
    }
    dependencies.waiting.whenWaiting = wake.follow
    return dependencies
  }

  /// While the app is open: a line that says it's there and carries nothing never says when it's back.
  func sendWhileOpen() async {
    await teacher.keptDay.restore()
    await waiting.sendAll()
    await teacher.keptDay.renew()

    while (try? await Task.sleep(for: .seconds(20))) != nil {
      if waiting.hasSomethingToSend { waiting.send() }
    }
  }

  /// The line is back.
  func reconnect() async {
    await waiting.sendAll()
    await teacher.keptDay.renew()
  }

  /// The app was just left, and the system stops it in a moment.
  func finishSending() async {
    guard waiting.hasSomethingToSend else { return }
    var time = UIBackgroundTaskIdentifier.invalid
    // An app that keeps the time it was lent past its end is stopped for good.
    func giveBack() {
      guard time != .invalid else { return }
      UIApplication.shared.endBackgroundTask(time)
      time = .invalid
    }
    time = UIApplication.shared.beginBackgroundTask(expirationHandler: giveBack)
    await sendBeforeStopping()
    giveBack()
  }

  /// The device forgets what was sent before the system stops the app, or the next opening sends it
  /// again.
  func sendBeforeStopping() async {
    sessions.readAgain()
    await waiting.sendAll()
    await kept.settle()
  }

  private static var apiBaseURL: URL {
    guard let value = Bundle.main.object(forInfoDictionaryKey: "ZoonkAPIBaseURL") as? String,
      let url = URL(string: value), url.host() != nil
    else {
      preconditionFailure("ZoonkAPIBaseURL is missing from the app configuration")
    }

    return url
  }
}
