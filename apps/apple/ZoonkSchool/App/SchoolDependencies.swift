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

  init(client: SchoolsClient, people: any PeopleHereStoring) {
    let sessions = SchoolSessions(api: LiveSchoolSessionAPI(client: client), store: people)
    self.client = client
    self.sessions = sessions
    secondStep = client.secondStep
    cache = SchoolCache(session: sessions)
    // Whoever left can't prove anything anymore, and what waited for it is theirs.
    sessions.whenLeft { [secondStep] _ in secondStep.settle(passed: false) }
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
