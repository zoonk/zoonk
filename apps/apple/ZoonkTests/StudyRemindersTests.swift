import XCTest

@testable import Zoonk

@MainActor
final class StudyRemindersTests: XCTestCase {
  func testRemindMeWithoutPermissionSavesNothing() async throws {
    let api = RemindersAPIStub()
    let store = try await makeStore(api: api, push: PushStub(token: "phone", allows: false))

    let result = await store.turnOnPush(at: "20:30")

    XCTAssertFalse(result)
    let writes = await api.writes
    XCTAssertEqual(writes, [])
  }

  func testAReminderAskedForWithoutATokenShowsAtOnceAndTurnsOnAtTheNextLaunch() async throws {
    let context = try await context(token: "a")
    let registration = TestGate()
    let api = RemindersAPIStub()
    let closed = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session),
      push: PushStub(token: "phone", registration: registration), defaults: context.defaults)
    await closed.reminder.load()

    let allowed = await closed.turnOnPush(at: "20:30")

    XCTAssertTrue(allowed, "the answer never waits for the token")
    let shown = try XCTUnwrap(closed.reminder.value)
    XCTAssertTrue(shown.pushOn && shown.time == "20:30" && closed.isThisPhone(shown))

    let reopened = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session), push: PushStub(token: "phone"),
      defaults: context.defaults)
    reopened.finishPush()

    try await waitForWrites(["select a phone", "update a 20:30 push true"], on: api)
    registration.open()
  }

  func testAReminderThatDidntSaveIsSentAgain() async throws {
    let api = RemindersAPIStub(failedUpdates: 1)
    let store = try await makeStore(api: api, push: PushStub(token: "phone"))
    let attempt = ["select a phone", "update a 20:30 push true"]
    _ = await store.turnOnPush(at: "20:30")
    try await waitForWrites(attempt, on: api)

    // What coming back to the app does, once the first try has ended.
    try await waitForWrites(attempt + attempt, on: api) { store.finishPush() }
  }

  func testAGuestWhoSignsUpBeforeTheTokenArrivesKeepsTheReminder() async throws {
    let api = RemindersAPIStub()
    let (context, registration) = try await waitForToken(askedBy: "guest", api: api)

    let failure = await context.session.signInWithEmailCode(email: "b@zoonk.test", code: "123456")
    XCTAssertNil(failure)
    registration.open()

    try await waitForWrites(["select b phone", "update b 20:30 push true"], on: api)
  }

  func testSettingsTurnsPushOnForThisPhoneOnlyWithPermission() async throws {
    let context = try await context(token: "a")
    context.defaults.set("phone", forKey: "studyReminderPushToken")
    let api = RemindersAPIStub(phones: ["a": "phone"])
    let store = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session),
      push: PushStub(token: "phone", allows: false), defaults: context.defaults)
    await store.reminder.load()
    let reminder = try XCTUnwrap(store.reminder.value)

    let result = await store.setPush(true, in: reminder)

    XCTAssertEqual(result, .denied)
    let writes = await api.writes
    XCTAssertEqual(writes, [], "blocked notifications never turn push on")
  }

  func testRegistrationStartedByACannotEnablePushForB() async throws {
    let api = RemindersAPIStub()
    let (context, registration) = try await waitForToken(askedBy: "a", api: api)

    try context.credentials.save("b")
    await context.session.reconcileSynchronizedCredential()
    XCTAssertEqual(context.session.authenticatedSession?.bearerToken, "b")
    registration.open()
    try await settle()

    let writes = await api.writes
    XCTAssertEqual(writes, [], "A's pending setup must not select a phone or enable push for B")
  }

  func testLaunchingBDoesNotLoseTheTokenRefreshOwedToA() async throws {
    let context = try await context(token: "b")
    context.defaults.set("old-token", forKey: "studyReminderPushToken")
    let api = RemindersAPIStub(phones: ["a": "old-token"])
    let store = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session), push: PushStub(token: "new-token"),
      defaults: context.defaults)
    await store.refreshPhoneToken()

    try context.credentials.save("a")
    await context.session.reconcileSynchronizedCredential()
    await store.refreshPhoneToken()

    let phone = await api.phone(for: "a")
    XCTAssertEqual(phone, "new-token", "A still selected this installation and needs its new token")
  }

  func testSelectionResponseAfterSessionChangesCannotEnablePreviousLearnersPush() async throws {
    let context = try await context(token: "a")
    let selection = TestGate()
    let api = RemindersAPIStub(selectionGate: selection)
    let store = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session), push: PushStub(token: "phone"),
      defaults: context.defaults)
    _ = await store.turnOnPush(at: "20:30")
    try await selection.waitUntilHeld()

    try context.credentials.save("b")
    await context.session.reconcileSynchronizedCredential()
    XCTAssertEqual(context.session.authenticatedSession?.bearerToken, "b")
    selection.open()
    try await settle()

    let writes = await api.writes
    XCTAssertEqual(
      writes, ["select a phone"], "A's setup must stop before enabling push after B signs in")
  }

  func testPushTurnedOffDuringASlowSetupStaysOff() async throws {
    let context = try await context(token: "a")
    let selection = TestGate()
    let api = RemindersAPIStub(selectionGate: selection)
    let store = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session), push: PushStub(token: "phone"),
      defaults: context.defaults)
    await store.reminder.load()
    _ = await store.turnOnPush(at: "20:30")
    try await selection.waitUntilHeld()

    await store.change(StudyReminderChange(pushOn: false))
    selection.open()
    try await settle()

    let writes = await api.writes
    XCTAssertEqual(
      writes, ["select a phone", "update a - push false"],
      "The later Off must win over the earlier setup's On")
  }

  func testFailedSelectionForBDoesNotLoseTheTokenRefreshOwedToA() async throws {
    let context = try await context(token: "b")
    context.defaults.set("old-token", forKey: "studyReminderPushToken")
    let api = RemindersAPIStub(phones: ["a": "old-token"], selectionErrorToken: "b")
    let store = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session), push: PushStub(token: "new-token"),
      defaults: context.defaults)
    _ = await store.useThisPhone()
    try await waitForWrites(["select b new-token"], on: api)

    try context.credentials.save("a")
    await context.session.reconcileSynchronizedCredential()
    await store.refreshPhoneToken()

    let phone = await api.phone(for: "a")
    XCTAssertEqual(phone, "new-token", "B's failed selection must leave A's token refresh possible")
  }

  func testPickedTimesRoundToTheQuarterHourTheyArriveAt() {
    XCTAssertEqual(ReminderTime.rounded("20:07"), "20:00")
    XCTAssertEqual(ReminderTime.rounded("20:08"), "20:15")
    XCTAssertEqual(ReminderTime.rounded("07:52"), "07:45")
    XCTAssertEqual(ReminderTime.rounded("23:53"), "23:45", "never past the day's last quarter")
  }

  func testTheLessonOpenedWhileAReminderSwitchesGoalsStaysOpen() async {
    let router = AppRouter()
    await router.openStudyReminder(goalID: "goal") { _ in
      router.open(.lesson(lessonId: "new"))
      return .done(())
    }
    XCTAssertEqual(router.tasks, [.lesson(lessonId: "new")])
  }

  func testATappedReminderMakesItsGoalActiveThenOpensToday() async throws {
    let tap = try XCTUnwrap(
      StudyReminderTap(["type": "study_reminder", "goalId": "goal-2", "aps": [:]]))
    XCTAssertNil(StudyReminderTap(["type": "other", "goalId": "goal-2"]))
    XCTAssertNil(StudyReminderTap(["type": "study_reminder"]))

    let router = AppRouter()
    router.select(.practice)
    router.open(.session)
    var switched: [String] = []

    await router.openStudyReminder(goalID: tap.goalID) { goalID in
      switched.append(goalID)
      return .failed(.network)
    }

    XCTAssertEqual(switched, ["goal-2"])
    XCTAssertEqual(router.selectedTab, .learn, "a failed switch still opens Today")
    XCTAssertEqual(router.tasks, [])
  }

  /// "Remind me" was pressed and the system hasn't given its token yet.
  private func waitForToken(askedBy learner: String, api: RemindersAPIStub) async throws -> (
    context: Context, registration: TestGate
  ) {
    let context = try await context(token: learner)
    let registration = TestGate()
    let store = StudyRemindersStore(
      api: api, cache: AppCache(session: context.session),
      push: PushStub(token: "phone", registration: registration), defaults: context.defaults)
    _ = await store.turnOnPush(at: "20:30")
    try await registration.waitUntilHeld()
    return (context, registration)
  }

  private func waitForWrites(
    _ expected: [String], on api: RemindersAPIStub, asking: @escaping () -> Void = {}
  ) async throws {
    try await waitForTestCondition("The server never got \(expected)") {
      asking()
      return await api.writes == expected
    }
  }

  /// Long enough for a write that must not go out to have gone out.
  private func settle() async throws {
    try await Task.sleep(for: .milliseconds(200))
  }

  private func makeStore(api: RemindersAPIStub, push: PushStub) async throws
    -> StudyRemindersStore
  {
    let context = try await context(token: "a")
    return StudyRemindersStore(
      api: api, cache: AppCache(session: context.session), push: push, defaults: context.defaults)
  }

  private typealias Context = (
    session: SessionStore, credentials: InMemorySessionCredentialStore, defaults: UserDefaults
  )

  private func context(token: String) async throws -> Context {
    let credentials = InMemorySessionCredentialStore(token: token)
    let session = SessionStore(
      api: AccountAPIStub(), credentialStore: credentials,
      googleAuthentication: GoogleAuthenticationClient())
    await session.restore()
    XCTAssertEqual(session.authenticatedSession?.bearerToken, token)
    return (session, credentials, ownDefaults())
  }
}

@MainActor
private final class PushStub: PushAccess {
  let token: String
  let allows: Bool
  let registration: TestGate?

  init(token: String, allows: Bool = true, registration: TestGate? = nil) {
    self.token = token
    self.allows = allows
    self.registration = registration
  }

  func requestAuthorization() async -> Bool { allows }
  func isAuthorized() async -> Bool { allows }
  func isDenied() async -> Bool { !allows }

  func deviceToken() async -> String? {
    await registration?.wait()
    return token
  }
}

/// One reminder per account, keyed by its bearer token.
private actor RemindersAPIStub: StudyRemindersAPIClient {
  private(set) var writes: [String] = []
  private var phones: [String: String]
  private var failedUpdates: Int
  private let selectionGate: TestGate?
  private let selectionErrorToken: String?

  init(
    phones: [String: String] = [:], failedUpdates: Int = 0,
    selectionGate: TestGate? = nil, selectionErrorToken: String? = nil
  ) {
    self.phones = phones
    self.failedUpdates = failedUpdates
    self.selectionGate = selectionGate
    self.selectionErrorToken = selectionErrorToken
  }

  func phone(for token: String) -> String? { phones[token] }

  func getReminder(token: String) async throws -> StudyReminder {
    reminder(token)
  }

  func updateReminder(token: String, _ change: StudyReminderChange) async throws -> StudyReminder {
    writes.append(
      "update \(token) \(change.time ?? "-") push \(change.pushOn.map(String.init) ?? "-")")

    if failedUpdates > 0 {
      failedUpdates -= 1
      throw APIError.unavailable
    }

    return change.applied(to: reminder(token))
  }

  func claimOffer(token: String) async throws -> Bool { true }

  func getNewsletter(token: String) async throws -> Bool? { nil }

  func setNewsletter(token: String, subscribed: Bool) async throws -> Bool { subscribed }

  func selectPhone(token: String, pushToken: String) async throws -> StudyReminder {
    writes.append("select \(token) \(pushToken)")

    if token == selectionErrorToken {
      throw APIError.network
    }

    phones[token] = pushToken
    await selectionGate?.wait()
    return reminder(token)
  }

  private func reminder(_ token: String) -> StudyReminder {
    StudyReminder(
      time: "19:00", timeZone: "America/Sao_Paulo", emailOn: false,
      emailAddress: "\(token)@zoonk.test", pushOn: false,
      phone: phones[token].map { StudyReminder.Phone(label: "iPhone", token: $0) }, quiet: false)
  }
}

private struct AccountAPIStub: AccountAPIClient {
  func getCurrentAccount(token: String) async throws -> CurrentAccount {
    CurrentAccount(
      account: AccountAccess(
        deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
      user: AccountUser(
        email: "\(token)@zoonk.test", id: token, image: nil, name: token, username: token))
  }

  func signInWithEmailCode(email: String, code: String, guestToken: String?) async throws -> String
  {
    "b"
  }

  func signOut(token: String) async throws {}

  func synchronizeAppleSubscription(token: String, signedTransaction: String) async throws
    -> AppleSubscriptionSynchronization
  {
    throw AccountAPIError.invalidResponse
  }
}
