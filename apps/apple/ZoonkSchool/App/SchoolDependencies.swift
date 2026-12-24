import Observation
import SwiftUI

typealias SchoolCache = SessionCache<SchoolSessions>

/// Everything that lives as long as the app, wired once.
@MainActor
@Observable
final class SchoolDependencies {
  let sessions: SchoolSessions
  let cache: SchoolCache
  let client: SchoolsClient
  let secondStep: SecondStep
  let waysIn: LiveWaysIn
  let images: ImageLoader
  let clock: SchoolClock
  let today: TodayStore
  let student: StudentStore
  let baseMaps: BaseMapStore
  let files: SchoolFiles

  init(
    client: SchoolsClient, people: any PeopleHereStoring, clock: SchoolClock = SchoolClock(),
    fetch: @escaping ImageLoader.Fetch = { try await URLSession.shared.data(for: $0) }
  ) {
    let sessions = SchoolSessions(api: LiveSchoolSessionAPI(client: client), store: people)
    self.client = client
    self.sessions = sessions
    secondStep = client.secondStep
    cache = SchoolCache(session: sessions)
    waysIn = LiveWaysIn(client: client)
    images = ImageLoader(apiBaseURL: client.baseURL, fetch: fetch)
    self.clock = clock
    today = TodayStore(client: client, cache: cache)
    let student = StudentStore(client: client, cache: cache)
    self.student = student
    let files = SchoolFiles(client: client, sessions: sessions)
    self.files = files
    let maps = BaseMapStore(client: client, cache: cache)
    baseMaps = maps
    client.baseMaps.connect { await maps.load($0) }
    // Whoever left can't prove anything anymore, and what waited for it is theirs.
    sessions.whenLeft { [secondStep] _ in secondStep.settle(passed: false) }
    sessions.whenLeft { _ in
      student.forget()
      files.forgetAll()
    }
  }

  static func live() -> SchoolDependencies {
    let secondStep = SecondStep()
    return SchoolDependencies(
      client: .live(baseURL: apiBaseURL, secondStep: secondStep), people: KeychainPeople())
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
