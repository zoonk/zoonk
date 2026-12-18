#if DEBUG
  import Foundation

  @MainActor
  struct UITestConfiguration {
    let dependencies: AppDependencies
    var fixtureFailure: String?

    nonisolated static var isEnabled: Bool {
      ProcessInfo.processInfo.arguments.contains("--ui-testing")
    }

    static var current: UITestConfiguration? {
      guard isEnabled else {
        return nil
      }

      let environment = ProcessInfo.processInfo.environment
      let clients = APIClientFactory.live(baseURL: AppConfiguration.current.apiBaseURL)

      do {
        return try fixtures(clients: clients, environment: environment)
      } catch {
        return UITestConfiguration(
          dependencies: AppDependencies(
            clients: clients, session: .preview(), imageLoader: .live(),
            subscriptionStore: .live()),
          fixtureFailure: String(describing: error))
      }
    }

    private static func fixtures(
      clients: APIClientFactory, environment: [String: String]
    ) throws -> UITestConfiguration {
      let fixtures = UITestFixtures(environment: environment)
      let summary = try fixtures.decode(
        Components.Schemas.LearnerSummary.self, "ZOONK_UI_TEST_SUMMARY")
      let buddyStatus = try fixtures.decode(BuddyStatus.self, "ZOONK_UI_TEST_BUDDY")

      return UITestConfiguration(
        dependencies: AppDependencies(
          clients: clients,
          session: try session(from: fixtures),
          imageLoader: .live(),
          subscriptionStore: .live(),
          buddyAPI: buddyStatus.map(UITestBuddyAPI.init),
          certificatesAPI: try fixtures.decode(
            [OwnedCertificate].self, "ZOONK_UI_TEST_CERTIFICATES"
          ).map(UITestCertificatesAPI.init),
          learnerSummaryAPI: summary.map {
            UITestLearnerSummaryAPI(summary: makeLearnerSummary($0))
          },
          progressAPI: try progressAPI(from: fixtures, clients: clients),
          tutorAPI: buddyStatus.map { _ in UITestTutorAPI() }))
    }

    private static func session(from fixtures: UITestFixtures) throws -> SessionStore {
      guard let account = try fixtures.decode(CurrentAccount.self, "ZOONK_UI_TEST_ACCOUNT") else {
        return .preview()
      }

      return .restored(
        account: account, api: UITestAccountAPI(account: account),
        googleAuthentication: GoogleAuthenticationClient())
    }

    private static func progressAPI(
      from fixtures: UITestFixtures, clients: APIClientFactory
    ) throws -> any ProgressAPIClient {
      guard
        let snapshot = try fixtures.decode(UITestProgressSnapshot.self, "ZOONK_UI_TEST_PROGRESS")
      else {
        return ProgressAPI(clients: clients)
      }

      return UITestProgressAPI(
        failure: fixtures.environment["ZOONK_UI_TEST_PROGRESS_FAILURE"]
          .flatMap(UITestProgressFailure.init(rawValue:)),
        snapshot: snapshot)
    }
  }

  private struct UITestFixtures {
    struct Failure: Error, CustomStringConvertible {
      let key: String
      let error: Error

      var description: String { "\(key) couldn't be decoded: \(error)" }
    }

    let environment: [String: String]

    func decode<Value: Decodable>(_ type: Value.Type, _ key: String) throws -> Value? {
      guard let json = environment[key] else {
        return nil
      }

      do {
        return try JSONDecoder().decode(type, from: Data(json.utf8))
      } catch {
        throw Failure(key: key, error: error)
      }
    }
  }

  private struct UITestCertificatesAPI: CertificatesAPIClient {
    let certificates: [OwnedCertificate]

    func list(token: String) async throws -> [OwnedCertificate] {
      return certificates
    }

    func claim(token: String, goalID: String) async throws -> [ClaimedCertificate] { [] }
    func markShown(token: String, code: String) async throws {}
  }

  private struct UITestProgressSnapshot: Decodable, Sendable {
    let activity: ActivityProgress
    let energy: EnergyProgress?
    let level: LevelProgress?
    let patterns: ScorePatterns?
    let score: ScoreProgress?
  }

  /// Reads the fixture's account, as a purchase does first; every write fails.
  private struct UITestAccountAPI: AccountAPIClient {
    let account: CurrentAccount

    func getCurrentAccount(token: String) async throws -> CurrentAccount {
      account
    }

    func deleteAccount(
      token: String, appleCredentials: AppleSignInCredentials?,
      emailCredentials: EmailReauthenticationCredentials?
    ) async throws -> AccountDeletionResponse {
      throw AccountAPIError.network
    }

    func sendEmailCode(email: String) async throws {
      throw AccountAPIError.network
    }

    func signInWithApple(
      _ credentials: AppleSignInCredentials, guestToken: String?
    ) async throws -> String {
      throw AccountAPIError.network
    }

    func signInWithEmailCode(
      email: String, code: String, guestToken: String?
    ) async throws -> String {
      throw AccountAPIError.network
    }

    func signInAsGuest() async throws -> String {
      throw AccountAPIError.network
    }

    func signInWithGoogle(idToken: String, guestToken: String?) async throws -> String {
      throw AccountAPIError.network
    }

    func signOut(token: String) async throws {
      throw AccountAPIError.network
    }

    func synchronizeAppleSubscription(
      token: String, signedTransaction: String
    ) async throws -> AppleSubscriptionSynchronization {
      throw AccountAPIError.network
    }

    func updateProfile(
      token: String, name: String?, username: String?
    ) async throws -> CurrentAccount {
      throw AccountAPIError.network
    }

    func getUsernameSuggestion(token: String) async throws -> String? {
      nil
    }

    func isUsernameAvailable(_ username: String) async throws -> Bool {
      true
    }
  }

  private struct UITestLearnerSummaryAPI: LearnerSummaryAPIClient {
    let summary: LearnerSummary

    func getSummary(token: String) async throws -> LearnerSummary {
      summary
    }

    func switchGoal(token: String, goalID: String) async throws {}

    func setReadingScript(token: String, language: String, script: ReadingScript) async throws
      -> Bool
    {
      true
    }

    func setTargetRegion(token: String, goalID: String, region: String?) async throws -> Bool {
      true
    }

    func setContentCountry(token: String, goalID: String, country: String?) async throws
      -> ContentCountryChange
    {
      .saved(nil, rebuild: .none)
    }

    func retryRebuild(token: String, goalID: String) async throws {}
    func setAudience(token: String, goalID: String, audience: String) async throws {}
  }

  private struct UITestBuddyAPI: BuddyAPIClient {
    let status: BuddyStatus

    func status(timeZone: String, token: String) async throws -> BuddyStatus {
      status
    }

    func conversations(goalId: String, cursor: String?, token: String) async throws
      -> BuddyConversations
    {
      BuddyConversations(conversations: [], currentId: nil, nextCursor: nil)
    }

    func deleteConversation(goalId: String, conversationId: String, token: String) async throws {}

    func collection(token: String) async throws -> BuddyCollection {
      BuddyCollection(
        ceremony: nil, glasses: [.init(glasses: .round, owned: true)], next: nil, trophy: nil,
        worn: .round)
    }

    func wins(cursor: String?, token: String) async throws -> ChallengeWinsPage {
      ChallengeWinsPage(nextCursor: nil, wins: [])
    }

    func save(_ buddy: BuddyChoice, token: String) async throws {}

    func wear(_ glasses: BuddyGlasses, token: String) async throws {}

    func answer(insightId: String, token: String) async throws -> MemoryInsight? {
      nil
    }
  }

  private struct UITestTutorAPI: TutorAPIClient {
    func thread(_ scope: TutorScope, cursor: String?, token: String) async throws
      -> TutorThreadPage
    {
      TutorThreadPage(turns: [], hasMore: false, nextCursor: nil)
    }

    func ask(
      _ scope: TutorScope, question: String, suggestion: String?, requestId: String, token: String
    ) async throws -> TutorAskedQuestion {
      throw TutorFailure.failed
    }

    func answer(questionId: String, token: String) -> AsyncThrowingStream<TutorAnswerEvent, Error> {
      AsyncThrowingStream { $0.finish(throwing: TutorFailure.failed) }
    }

    func question(id: String, token: String) async throws -> TutorTurn {
      throw APIError.notFound
    }

    func decidePlanChange(
      goalId: String, changeId: String, decision: PlanChangeDecision, quote: PlanChangeQuote?,
      token: String
    ) async throws -> Components.Schemas.PathPlanChange {
      throw APIError.unavailable
    }

    func undoMemoryChanges(_ changes: [TutorMemoryChange], token: String) async throws -> Bool {
      throw APIError.unavailable
    }

    func decideTeachingChange(
      changeId: String, decision: TeachingChangeDecision, quote: PlanChangeQuote?, token: String
    ) async throws -> Components.Schemas.TeachingChangeDecision? {
      throw APIError.unavailable
    }

    func learnedSuggestion(stepId: String, token: String) async throws -> String? {
      nil
    }
  }

  private enum UITestProgressFailure: String, Sendable {
    case activityUnauthorized = "activity-unauthorized"
  }

  private actor UITestProgressAPI: ProgressAPIClient {
    let failure: UITestProgressFailure?
    let snapshot: UITestProgressSnapshot

    init(failure: UITestProgressFailure?, snapshot: UITestProgressSnapshot) {
      self.failure = failure
      self.snapshot = snapshot
    }

    func getActivity(token: String) async throws -> ActivityProgress {
      if failure == .activityUnauthorized {
        throw APIError.unauthorized
      }

      return snapshot.activity
    }

    func getEnergy(token: String) async throws -> EnergyProgress? {
      snapshot.energy
    }

    func getLevel(token: String) async throws -> LevelProgress? {
      snapshot.level
    }

    func getScore(token: String) async throws -> ScoreProgress? {
      snapshot.score
    }

    func getScorePatterns(token: String) async throws -> ScorePatterns? {
      snapshot.patterns
    }
  }
#endif
