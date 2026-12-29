import Testing

@testable import ZoonkCore

@MainActor
struct PasskeyChangesTests {
  @Test(arguments: [PasskeyChange.add, .delete(id: "phone")])
  func someoneWhoLostTheirPasskeyGetsThroughWithAnEmailedCode(change: PasskeyChange) async throws {
    let api = PasskeysAPIStub()
    let page = await Page(api: api)
    page.prompt.signing = .failure(.canceled)

    page.changes.start(change, in: page.store, with: page.prompt)
    try await waitForTestCondition { page.changes.unconfirmed != nil }
    #expect(page.changes.unconfirmed == change)

    page.changes.emailCode(in: page.store, with: page.prompt)
    try await waitForTestCondition { page.changes.codeEntry != nil }
    let entry = try #require(page.changes.codeEntry)

    entry.code.text = "000000"
    entry.submit()
    try await waitForTestCondition { entry.failure == .invalidCode }
    #expect(page.changes.unconfirmed == change)

    entry.code.text = PasskeysAPIStub.code
    entry.submit()
    try await waitForTestCondition {
      page.changes.codeEntry == nil && page.changes.running == nil
    }

    #expect(page.changes.unconfirmed == nil)
    #expect(page.changes.failure == nil)
    #expect(page.store.passkeys.value?.map(\.id) == (change == .add ? ["phone", "new"] : []))
  }

  @Test func aCodeIsAskedForAtOnceWithoutAPasskeyToConfirmWith() async throws {
    let api = PasskeysAPIStub()
    api.confirmation = PasskeyConfirmation(emailCodeWorks: true, requestJson: nil)
    let page = await Page(api: api)

    page.changes.start(.add, in: page.store, with: page.prompt)
    try await waitForTestCondition { page.changes.codeEntry != nil }

    #expect(page.changes.unconfirmed == nil)
  }

  @Test func aProofSignedAfterTheSessionChangedIsNeverSentForTheNewOne() async throws {
    let api = PasskeysAPIStub()
    let page = await Page(api: api)
    let answered = TestGate()
    page.prompt.beforeSigning = { await answered.wait() }

    page.changes.start(.delete(id: "phone"), in: page.store, with: page.prompt)
    try await waitForTestCondition { page.prompt.isSigning }
    await page.session.expire(try #require(page.session.authenticatedSession))
    _ = await page.session.signInWithEmailCode(email: "other@zoonk.test", code: "123456")
    #expect(page.session.authenticatedSession?.bearerToken == "other")
    answered.open()
    try await waitForTestCondition { page.changes.running == nil }

    #expect(api.asked.map(\.token) == ["preview"])
    #expect(page.changes.unconfirmed == nil)
    #expect(page.changes.failure == nil)
  }

  @Test func aPromptAnsweredAfterThePageClosedShowsNothingButKeepsTheNewPasskey() async throws {
    let api = PasskeysAPIStub()
    api.confirmation = nil
    let page = await Page(api: api)
    let answered = TestGate()
    page.prompt.beforeCreating = { await answered.wait() }

    page.changes.start(.add, in: page.store, with: page.prompt)
    try await waitForTestCondition { page.prompt.isCreating }
    page.changes.leave()
    answered.open()
    try await waitForTestCondition { page.store.passkeys.value?.count == 2 }

    #expect(page.changes.running == nil)
    #expect(page.changes.failure == nil)
    #expect(page.changes.codeEntry == nil)
  }

  @Test func aCodeCheckedAfterItsSheetClosedAsksForNothingMore() async throws {
    let api = PasskeysAPIStub()
    api.confirmation = PasskeyConfirmation(emailCodeWorks: true, requestJson: nil)
    let page = await Page(api: api)
    let checked = TestGate()
    let answered = TestGate()
    api.beforeCheckingCode = {
      await checked.wait()
      answered.open()
    }

    page.changes.start(.add, in: page.store, with: page.prompt)
    try await waitForTestCondition { page.changes.codeEntry != nil }
    let entry = try #require(page.changes.codeEntry)
    entry.code.text = PasskeysAPIStub.code
    entry.submit()
    page.changes.codeEntry = nil
    checked.open()
    await answered.wait()
    for _ in 0..<20 { await Task.yield() }

    #expect(!page.prompt.isCreating)
    #expect(page.changes.running == nil)
  }

  @Test func aCodeSentAfterThePageClosedOpensNothing() async throws {
    let api = PasskeysAPIStub()
    api.confirmation = PasskeyConfirmation(emailCodeWorks: true, requestJson: nil)
    let page = await Page(api: api)
    let sent = TestGate()
    page.account.beforeSending = { await sent.wait() }

    page.changes.start(.add, in: page.store, with: page.prompt)
    try await waitForTestCondition { page.account.isSending }
    page.changes.leave()
    sent.open()
    try await waitForTestCondition { !page.session.isWorking }

    #expect(page.changes.codeEntry == nil)
  }
}

@MainActor
private struct Page {
  let account = AccountAPIStub()
  let changes = PasskeyChanges()
  let prompt = PasskeyPromptStub()
  let session: SessionStore
  let store: PasskeysStore

  init(api: PasskeysAPIStub) async {
    session = SessionStore(
      api: account, credentialStore: InMemorySessionCredentialStore(token: "preview"),
      googleAuthentication: StubGoogleAuthentication())
    await session.restore()
    store = PasskeysStore(api: api, cache: AppCache(session: session))
    await store.passkeys.load()
  }
}

@MainActor
private final class PasskeyPromptStub: PasskeyPrompting {
  let canCreate = true
  let deviceName = "iPhone"
  var signing = Result<String, PasskeyPromptError>.success("signed")
  var beforeCreating: () async -> Void = {}
  var beforeSigning: () async -> Void = {}
  private(set) var isCreating = false
  private(set) var isSigning = false

  func create(requestJson: String) async throws(PasskeyPromptError) -> String {
    isCreating = true
    await beforeCreating()
    return "created"
  }

  func sign(requestJson: String, onlyIfHere: Bool) async throws(PasskeyPromptError) -> String {
    isSigning = true
    await beforeSigning()
    return try signing.get()
  }

  func forget(requestJson: String, responseJson: String) {}
}

/// Asks for `confirmation` until a request carries `code`. Only the main actor uses it.
private final class PasskeysAPIStub: PasskeysAPIClient, @unchecked Sendable {
  static let code = "123456"

  var confirmation: PasskeyConfirmation? = PasskeyConfirmation(
    emailCodeWorks: true, requestJson: "request")
  var beforeCheckingCode: @MainActor () async -> Void = {}
  private(set) var asked = [(change: PasskeyChange, token: String)]()
  private var passkeys = [Passkey(id: "phone", name: "iPhone", createdAt: nil)]

  func getPasskeys(token: String) async throws -> [Passkey] { passkeys }

  func ask(_ change: PasskeyChange, proof: PasskeyProof?, token: String) async throws
    -> PasskeyAnswer
  {
    asked.append((change, token))

    if case .emailCode = proof {
      await beforeCheckingCode()
    }

    switch proof {
    case .emailCode(Self.code): break
    case .emailCode: return .codeRefused(.invalidCode)
    case .passkey, nil:
      if let confirmation { return .proofNeeded(confirmation) }
    }

    switch change {
    case .add:
      return .attempt(PasskeyAttempt(attemptToken: "attempt", requestJson: "request"))
    case .delete(let id):
      passkeys.removeAll { $0.id == id }
      return .deleted
    }
  }

  func savePasskey(_ responseJson: String, attemptToken: String, name: String, token: String)
    async throws -> PasskeySaving
  {
    let passkey = Passkey(id: "new", name: name, createdAt: nil)
    passkeys.append(passkey)
    return .saved(passkey)
  }

  func renamePasskey(id: String, name: String, token: String) async throws -> Passkey {
    throw APIError.unavailable
  }
}

/// Only the main actor uses it.
private final class AccountAPIStub: AccountAPIClient, @unchecked Sendable {
  var beforeSending: @MainActor () async -> Void = {}
  private(set) var isSending = false

  func getCurrentAccount(token: String) async throws -> CurrentAccount { .testFixture }
  func sendEmailCode(email: String) async throws {
    isSending = true
    await beforeSending()
  }
  func signInWithEmailCode(email: String, code: String, guestToken: String?) async throws -> String
  { "other" }
  func deleteAccount(
    token: String, appleCredentials: AppleSignInCredentials?,
    emailCredentials: EmailReauthenticationCredentials?
  ) async throws -> AccountDeletionResponse { throw AccountAPIError.invalidResponse }
  func signInWithApple(_ credentials: AppleSignInCredentials, guestToken: String?) async throws
    -> String
  { throw AccountAPIError.invalidResponse }
  func signInAsGuest() async throws -> String { throw AccountAPIError.invalidResponse }
  func signInWithGoogle(idToken: String, guestToken: String?) async throws -> String {
    throw AccountAPIError.invalidResponse
  }
  func signInWithPasskey(_ responseJson: String, attemptToken: String, guestToken: String?)
    async throws -> String
  { throw AccountAPIError.invalidResponse }
  func signOut(token: String) async throws {}
  func startPasskeySignIn() async throws -> PasskeyAttempt { throw AccountAPIError.invalidResponse }
  func synchronizeAppleSubscription(token: String, signedTransaction: String) async throws
    -> AppleSubscriptionSynchronization
  { throw AccountAPIError.invalidResponse }
  func updateProfile(token: String, name: String?, username: String?) async throws -> CurrentAccount
  { throw AccountAPIError.invalidResponse }
  func getUsernameSuggestion(token: String) async throws -> String? { nil }
  func isUsernameAvailable(_ username: String) async throws -> Bool { false }
}
