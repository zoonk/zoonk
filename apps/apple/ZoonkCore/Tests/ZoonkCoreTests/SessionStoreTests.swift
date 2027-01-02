import XCTest

@testable import ZoonkCore

final class SessionStoreTests: XCTestCase {
  @MainActor
  func testBuddyTabFollowsTheRestoredAccountAndClearsOnSignOut() async throws {
    let memory = BuddyTabMemory(defaults: ownDefaults())
    let milo = buddyTab("Milo", kind: "otto", energy: 82)
    memory.remember(milo, accountID: "learner", sessionToken: "stored-session")

    let api = SessionStoreAPIStub(
      currentAccountResult: .success(makeAccount(userID: "learner")),
      emailSignInResult: .success("other-session"), signOutResult: .success(()))
    let credentials = SessionCredentialStoreSpy(token: "stored-session")
    let session = SessionStore(
      api: api, credentialStore: credentials,
      googleAuthentication: GoogleAuthenticationSpy(), buddyTabMemory: memory)

    XCTAssertEqual(session.rememberedBuddyTab, milo)
    await session.restore()
    XCTAssertEqual(session.rememberedBuddyTab, milo)
    XCTAssertNil(memory.tab(for: "unrelated"))
    session.rememberBuddyTab(buddyTab("Rex"), accountID: "unrelated")
    XCTAssertEqual(session.rememberedBuddyTab, milo)

    let other = makeAccount(userID: "other")
    api.currentAccountResult = .success(other)
    _ = await session.signInWithEmailCode(email: other.user.email, code: "123456")
    XCTAssertEqual(session.account?.user.id, "other")
    XCTAssertNil(session.rememberedBuddyTab)
    XCTAssertNil(memory.last)

    let noodle = buddyTab("Noodle", kind: "noodle", energy: nil)
    session.rememberBuddyTab(noodle, accountID: "other")
    XCTAssertEqual(session.rememberedBuddyTab, noodle)
    _ = await session.signOut()
    XCTAssertNil(session.rememberedBuddyTab)
    XCTAssertNil(memory.last)
    XCTAssertNil(credentials.token)
  }

  @MainActor
  func testBuddyTabWaitsForTheSessionWhenTheStoredCredentialIsAnotherSignIn() throws {
    let memory = BuddyTabMemory(defaults: ownDefaults())
    memory.remember(buddyTab("Milo"), accountID: "learner", sessionToken: "learner-session")

    let session = SessionStore(
      api: SessionStoreAPIStub(currentAccountResult: .success(makeAccount(userID: "other"))),
      credentialStore: SessionCredentialStoreSpy(token: "synced-other-session"),
      googleAuthentication: GoogleAuthenticationSpy(), buddyTabMemory: memory)

    XCTAssertNil(session.rememberedBuddyTab)
  }

  private func buddyTab(_ name: String, kind: String = "zu", energy: Double? = nil)
    -> RememberedBuddyTab
  {
    RememberedBuddyTab(name: name, kind: kind, glasses: "round", belt: "green", energy: energy)
  }

  @MainActor
  func testDeletionCodeGoesToCurrentAccountEmail() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    api.emailCodeResult = .success(())
    let store = SessionCredentialStoreSpy(token: "old-session")
    let session = makeSession(api: api, credentialStore: store)
    await session.restore()
    let sent = await session.sendAccountEmailCode()
    XCTAssertEqual(sent, .sent)
    XCTAssertEqual(api.emailCodeRequests.last, "learner@zoonk.test")
    XCTAssertEqual(store.savedTokens, [])
  }

  @MainActor
  func testDeletionCodeDeliveryKeepsActionableErrorsAndUsesDeliveryFallback() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "old-session"))
    await session.restore()
    for (error, failure) in [
      (AccountAPIError.network, AccountFailure.emailCodeDelivery), (.rateLimited, .rateLimited),
      (.invalidEmail, .invalidEmail),
      (.invalidResponse, .emailCodeDelivery), (.unauthorized, .emailCodeDelivery),
    ] {
      api.emailCodeResult = .failure(error)
      let sent = await session.sendAccountEmailCode()
      XCTAssertEqual(sent, .failed(failure))
      XCTAssertNotNil(session.account)
    }
  }

  @MainActor
  func testDeletionCodeIgnoresSuccessAndFailureAfterCredentialReplacement() async {
    for error in [AccountAPIError?.none, .some(.network)] {
      let account = makeAccount()
      let api = SessionStoreAPIStub(currentAccountResult: .success(account))
      let gate = RequestGate<CurrentAccount>()
      api.emailCodeHandler = { _ in
        _ = try await gate.load()
        if let error { throw error }
      }
      let store = SessionCredentialStoreSpy(token: "old-session")
      let session = makeSession(api: api, credentialStore: store)
      await session.restore()
      let request = Task { await session.sendAccountEmailCode() }
      await gate.waitUntilStarted()
      store.token = "replacement-session"
      gate.resume(returning: account)
      let sent = await request.value
      XCTAssertEqual(sent, .dropped)
      XCTAssertNil(session.failure)
      XCTAssertEqual(store.token, "replacement-session")
      XCTAssertFalse(session.isWorking)
    }
  }

  @MainActor
  func testDeletionCodeIgnoresSuccessAndFailureAfterAccountReplacement() async {
    for error in [AccountAPIError?.none, .some(.network)] {
      let account = makeAccount(userID: "account-a")
      let replacementAccount = makeAccount(userID: "account-b")
      let api = SessionStoreAPIStub(
        currentAccountResult: .success(account),
        emailSignInResult: .success("replacement-session"))
      let gate = RequestGate<CurrentAccount>()
      api.emailCodeHandler = { _ in
        _ = try await gate.load()
        if let error { throw error }
      }
      let store = SessionCredentialStoreSpy(token: "old-session")
      let session = makeSession(api: api, credentialStore: store)
      await session.restore()
      let request = Task { await session.sendAccountEmailCode() }
      await gate.waitUntilStarted()
      api.currentAccountResult = .success(replacementAccount)
      _ = await session.signInWithEmailCode(email: replacementAccount.user.email, code: "123456")
      gate.resume(returning: account)

      let sent = await request.value
      XCTAssertEqual(sent, .dropped)
      XCTAssertEqual(session.state, .signedIn(replacementAccount))
      XCTAssertEqual(session.authenticatedSession?.bearerToken, "replacement-session")
      XCTAssertEqual(store.token, "replacement-session")
      XCTAssertEqual(store.deleteCallCount, 0)
      XCTAssertNil(session.failure)
      XCTAssertFalse(session.isWorking)
    }
  }

  @MainActor
  func testDeletionCodeIgnoresSuccessAndFailureAfterSignOut() async {
    for error in [AccountAPIError?.none, .some(.network)] {
      let account = makeAccount()
      let api = SessionStoreAPIStub(
        currentAccountResult: .success(account), signOutResult: .success(()))
      let gate = RequestGate<CurrentAccount>()
      api.emailCodeHandler = { _ in
        _ = try await gate.load()
        if let error { throw error }
      }
      let store = SessionCredentialStoreSpy(token: "old-session")
      let session = makeSession(api: api, credentialStore: store)
      await session.restore()
      let request = Task { await session.sendAccountEmailCode() }
      await gate.waitUntilStarted()
      _ = await session.signOut()
      gate.resume(returning: account)

      let sent = await request.value
      XCTAssertEqual(sent, .dropped)
      XCTAssertEqual(session.state, .signedOut(sessionEnded: false))
      XCTAssertNil(session.authenticatedSession)
      XCTAssertNil(store.token)
      XCTAssertNil(session.failure)
      XCTAssertFalse(session.isWorking)
    }
  }

  @MainActor
  func testInterruptionsDoNotStrandDeliveryOrDeletionBusyState() async {
    let cases: [(Bool, AccountAPIError?)] = [
      (false, nil), (true, nil), (false, .network), (true, .network),
    ]
    for (isDeletion, error) in cases {
      let account = makeAccount()
      let api = SessionStoreAPIStub(currentAccountResult: .success(account))
      api.appleSubscriptionResult = .success(
        AppleSubscriptionSynchronization(account: account, isActive: true))
      let gate = RequestGate<CurrentAccount>()
      api.emailCodeHandler = { _ in
        _ = try await gate.load()
        if let error { throw error }
      }
      api.deletionHandler = { _, _, _ in
        _ = try await gate.load()
        if let error { throw error }
        return AccountDeletionResponse(appleAuthorizationRevoked: nil)
      }
      let store = SessionCredentialStoreSpy(token: "old-session")
      let session = makeSession(api: api, credentialStore: store)
      await session.restore()
      let request = Task<AccountDeletionResult?, Never> {
        if isDeletion {
          return await session.deleteAccount(reauthorizedEmail: account.user.email, code: "123456")
        }
        let sent = await session.sendAccountEmailCode()
        XCTAssertEqual(sent, error == nil ? .sent : .failed(.emailCodeDelivery))
        return nil
      }
      await gate.waitUntilStarted()
      let synchronized = await session.synchronizeAppleSubscription(
        signedTransaction: "transaction", expectedAccountID: account.user.id)
      XCTAssertEqual(synchronized, .synchronizedActive)
      XCTAssertTrue(session.isWorking)
      gate.resume(returning: account)
      let result = await request.value
      XCTAssertEqual(result, isDeletion ? (error == nil ? .deleted : .failed(.network)) : nil)
      XCTAssertFalse(session.isWorking)
      XCTAssertEqual(
        session.state,
        isDeletion && error == nil ? .signedOut(sessionEnded: false) : .signedIn(account))
      XCTAssertEqual(store.token, isDeletion && error == nil ? nil : "old-session")
    }
  }

  @MainActor
  func testOldDeletionCodeCompletionKeepsNewerOperationWorking() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(currentAccountResult: .success(account))
    let deliveryGate = RequestGate<CurrentAccount>()
    let profileGate = RequestGate<CurrentAccount>()
    api.emailCodeHandler = { _ in _ = try await deliveryGate.load() }
    api.updateProfileHandler = { _, _, _ in try await profileGate.load() }
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "old-session"))
    await session.restore()
    let delivery = Task { await session.sendAccountEmailCode() }
    await deliveryGate.waitUntilStarted()
    let profile = Task { await session.updateProfile(name: "Updated", username: "learner") }
    await profileGate.waitUntilStarted()
    deliveryGate.resume(returning: account)
    let sent = await delivery.value
    XCTAssertEqual(sent, .sent)
    XCTAssertTrue(session.isWorking)
    profileGate.resume(returning: makeAccount(name: "Updated"))
    let saved = await profile.value
    XCTAssertEqual(saved, .saved)
    XCTAssertFalse(session.isWorking)
  }

  @MainActor
  func testEmailDeletionDoesNotClearReplacementCredentialOrPublishLateFailure() async {
    for error in [
      AccountAPIError?.none, .some(.accountMismatch), .some(.unauthorized), .some(.network),
    ] {
      let account = makeAccount()
      let api = SessionStoreAPIStub(currentAccountResult: .success(account))
      let gate = RequestGate<CurrentAccount>()
      api.deletionHandler = { _, _, _ in
        _ = try await gate.load()
        if let error { throw error }
        return AccountDeletionResponse(appleAuthorizationRevoked: nil)
      }
      let store = SessionCredentialStoreSpy(token: "old-session")
      let session = makeSession(api: api, credentialStore: store)
      await session.restore()
      let request = Task {
        await session.deleteAccount(reauthorizedEmail: account.user.email, code: "123456")
      }
      await gate.waitUntilStarted()
      store.token = "replacement-session"
      gate.resume(returning: account)
      let result = await request.value
      XCTAssertEqual(result, .dropped)
      XCTAssertEqual(store.token, "replacement-session")
      XCTAssertEqual(store.deleteCallCount, 0)
    }
  }

  @MainActor
  func testEmailDeletionUsesOriginalBearerAndCodeWithoutSigningIn() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(currentAccountResult: .success(account))
    api.deletionHandler = { token, apple, email in
      XCTAssertEqual(token, "old-session")
      XCTAssertNil(apple)
      XCTAssertEqual(email?.email, account.user.email)
      XCTAssertEqual(email?.otp, "123456")
      return AccountDeletionResponse(appleAuthorizationRevoked: nil)
    }
    let store = SessionCredentialStoreSpy(token: "old-session")
    let session = makeSession(api: api, credentialStore: store)
    await session.restore()
    let result = await session.deleteAccount(reauthorizedEmail: account.user.email, code: "123456")
    XCTAssertEqual(result, .deleted)
    XCTAssertEqual(session.state, .signedOut(sessionEnded: false))
    XCTAssertNil(store.token)
    XCTAssertEqual(store.savedTokens, [])
  }

  @MainActor
  func testDeletionIsForTheAccountSignedInWhenTheLearnerConfirmed() async throws {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    var deleted = [String]()
    api.deletionHandler = { token, _, _ in
      deleted.append(token)
      return AccountDeletionResponse(appleAuthorizationRevoked: nil)
    }
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "confirmed-session"))
    await session.restore()
    let confirmed = try XCTUnwrap(session.authenticatedSession)

    let deletion = Task { await session.deleteAccount() }
    let sessionChange = Task { await session.expire(confirmed) }
    _ = await deletion.value
    await sessionChange.value

    XCTAssertEqual(deleted, ["confirmed-session"])
  }

  @MainActor
  func testEmailDeletionKeepsRecoverableCodeAndDeliveryErrors() async {
    for (error, failure) in [
      (AccountAPIError.invalidCode, AccountFailure.invalidCode),
      (.expiredCode, .expiredCode), (.lockedCode, .lockedCode),
      (.accountMismatch, .accountMismatch), (.rateLimited, .rateLimited),
      (.network, .network), (.invalidResponse, .accountDeletion),
    ] {
      let account = makeAccount()
      let api = SessionStoreAPIStub(currentAccountResult: .success(account))
      api.deletionHandler = { _, _, _ in throw error }
      let store = SessionCredentialStoreSpy(token: "old-session")
      let session = makeSession(api: api, credentialStore: store)
      await session.restore()
      let result = await session.deleteAccount(
        reauthorizedEmail: account.user.email, code: "123456")
      XCTAssertEqual(result, .failed(failure))
      XCTAssertEqual(session.state, .signedIn(account))
      XCTAssertEqual(store.token, "old-session")
      XCTAssertEqual(store.deleteCallCount, 0)
    }
  }

  @MainActor
  func testDeletionRefusedWithoutAnEmailCodeAsksForOne() async {
    let credentials = AppleSignInCredentials(
      authorizationCode: "code", email: nil, firstName: nil, identityToken: "token", lastName: nil,
      nonce: "nonce")
    let cases: [(AccountAPIError, direct: AccountDeletionResult, apple: AccountDeletionResult)] = [
      (.reauthenticationRequired, .emailReauthenticationRequired, .emailReauthenticationRequired),
      (.appleCredentialMismatch, .failed(.accountDeletion), .emailReauthenticationRequired),
      (.network, .failed(.network), .emailReauthenticationRequired),
    ]
    for (error, direct, apple) in cases {
      let account = makeAccount()
      let api = SessionStoreAPIStub(currentAccountResult: .success(account))
      api.deletionHandler = { _, _, _ in throw error }
      let session = makeSession(
        api: api, credentialStore: SessionCredentialStoreSpy(token: "old-session"))
      await session.restore()
      let directResult = await session.deleteAccount()
      let appleResult = await session.deleteAccount(reauthorizedWith: credentials)
      XCTAssertEqual(directResult, direct)
      XCTAssertEqual(appleResult, apple)
      XCTAssertEqual(session.state, .signedIn(account))
    }
  }

  @MainActor
  func testAmbiguousEmailDeletionCannotReconcileOverReplacementCredential() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(currentAccountResult: .success(account))
    api.deletionHandler = { _, _, _ in throw AccountAPIError.network }
    let store = SessionCredentialStoreSpy(token: "old-session")
    let session = makeSession(api: api, credentialStore: store)
    await session.restore()
    let gate = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { _ in try await gate.load() }
    let request = Task {
      await session.deleteAccount(reauthorizedEmail: account.user.email, code: "123456")
    }
    await gate.waitUntilStarted()
    store.token = "replacement-session"
    gate.resume(returning: makeAccount(name: "Old snapshot"))
    let result = await request.value
    XCTAssertEqual(result, .dropped)
    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertEqual(store.token, "replacement-session")
    XCTAssertEqual(store.deleteCallCount, 0)
  }

  @MainActor
  func testRestoreWithoutCredentialSignsOut() async {
    let credentialStore = SessionCredentialStoreSpy()
    let session = makeSession(credentialStore: credentialStore)

    await session.restore()

    XCTAssertEqual(session.state, .signedOut(sessionEnded: false))
    XCTAssertNil(session.failure)
  }

  @MainActor
  func testRestoreWithUnauthorizedCredentialClearsLocalSession() async {
    let credentialStore = SessionCredentialStoreSpy(token: "expired-session")
    let googleAuthentication = GoogleAuthenticationSpy()
    let session = makeSession(
      api: SessionStoreAPIStub(currentAccountResult: .failure(.unauthorized)),
      credentialStore: credentialStore,
      googleAuthentication: googleAuthentication)

    await session.restore()

    XCTAssertEqual(session.state, .signedOut(sessionEnded: true))
    XCTAssertNil(credentialStore.token)
    XCTAssertEqual(credentialStore.deleteCallCount, 1)
    XCTAssertEqual(googleAuthentication.signOutCallCount, 1)
    XCTAssertNil(session.failure)
  }

  @MainActor
  func testRestoreWithTemporaryFailurePreservesCredential() async {
    let credentialStore = SessionCredentialStoreSpy(token: "stored-session")
    let api = SessionStoreAPIStub(currentAccountResult: .failure(.network))
    let session = makeSession(api: api, credentialStore: credentialStore)

    await session.restore()

    XCTAssertEqual(session.state, .unavailable)
    XCTAssertEqual(session.failure, .network)
    let account = makeAccount()
    let guest = makeAccount(userID: "guest")
    api.guestSignInResult = .success("guest-session")
    api.currentAccountHandler = { $0 == "stored-session" ? account : guest }
    let continued = await session.continueAsGuest()
    XCTAssertFalse(continued)
    XCTAssertTrue(credentialStore.savedTokens.isEmpty)
    await session.retryRestore()
    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertEqual(credentialStore.token, "stored-session")
    XCTAssertEqual(credentialStore.deleteCallCount, 0)
  }

  @MainActor
  func testCancelledRestoreCanRestartWithoutPublishingFailure() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub()
    api.currentAccountError = CancellationError()
    let credentialStore = SessionCredentialStoreSpy(token: "stored-session")
    let session = makeSession(api: api, credentialStore: credentialStore)

    await session.restore()

    XCTAssertEqual(session.state, .restoring)
    XCTAssertNil(session.failure)
    XCTAssertEqual(credentialStore.token, "stored-session")

    api.currentAccountError = nil
    api.currentAccountResult = .success(account)
    await session.restore()

    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertNil(session.failure)
  }

  @MainActor
  func testSignOutDoesNotReportSignedOutWhenCredentialDeletionFails() async {
    let account = makeAccount()
    let credentialStore = SessionCredentialStoreSpy(token: "stored-session")
    let session = makeSession(
      api: SessionStoreAPIStub(
        currentAccountResult: .success(account),
        signOutResult: .success(())),
      credentialStore: credentialStore)

    await session.restore()
    credentialStore.deleteError = SessionCredentialStoreSpyError.deletionFailed
    _ = await session.signOut()

    XCTAssertEqual(session.state, .unavailable)
    XCTAssertEqual(session.failure, .network)
    XCTAssertEqual(credentialStore.token, "stored-session")
    XCTAssertEqual(credentialStore.deleteCallCount, 1)
  }

  @MainActor
  func testEmailSignInValidatesAndStoresSession() async {
    let account = makeAccount()
    let credentialStore = SessionCredentialStoreSpy()
    let session = makeSession(
      api: SessionStoreAPIStub(
        currentAccountResult: .success(account),
        emailSignInResult: .success("new-session")),
      credentialStore: credentialStore)

    let failure = await session.signInWithEmailCode(email: "learner@zoonk.test", code: "123456")

    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertEqual(credentialStore.token, "new-session")
    XCTAssertEqual(credentialStore.savedTokens, ["new-session"])
    XCTAssertNil(failure)
  }

  /// The server may have moved the guest's plan to the account by the time the page goes away.
  @MainActor
  func testLeavingThePageStillFinishesASignInTheServerAnswered() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(emailSignInResult: .success("account-session"))
    let gate = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { _ in
      let account = try await gate.load()
      try Task.checkCancellation()
      return account
    }
    let credentialStore = SessionCredentialStoreSpy()
    let session = makeSession(api: api, credentialStore: credentialStore)
    let page = Task {
      await session.signInWithEmailCode(email: "learner@zoonk.test", code: "123456")
    }

    await gate.waitUntilStarted()
    page.cancel()
    gate.resume(returning: account)
    _ = await page.value

    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertEqual(credentialStore.token, "account-session")
  }

  @MainActor
  func testAGuestThatFinishesAfterASignInKeepsTheSignIn() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(emailSignInResult: .success("account-session"))
    api.guestSignInResult = .success("guest-session")
    let credentialStore = SessionCredentialStoreSpy()
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()
    let guest = makeAccount(userID: "guest")
    api.currentAccountHandler = { token in
      guard token == "guest-session" else {
        return account
      }

      _ = await session.signInWithEmailCode(email: "learner@zoonk.test", code: "123456")
      return guest
    }

    let started = await session.continueAsGuest()

    XCTAssertTrue(started)
    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertEqual(credentialStore.savedTokens, ["account-session"])
  }

  @MainActor
  func testGuestCannotOverwriteASignInThatSyncsWhileItStarts() async {
    let credentialStore = SessionCredentialStoreSpy()
    let api = SessionStoreAPIStub()
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()

    let learner = makeAccount()
    let guest = makeAccount(userID: "guest")
    api.guestSignInResult = .success("guest-session")
    api.currentAccountHandler = { token in
      if token == "synced-session" { return learner }
      credentialStore.token = "synced-session"
      return guest
    }

    let continued = await session.continueAsGuest()
    XCTAssertTrue(continued)
    XCTAssertEqual(session.state, .signedIn(learner))
    XCTAssertEqual(credentialStore.token, "synced-session")
    XCTAssertTrue(credentialStore.savedTokens.isEmpty)
  }

  @MainActor
  func testSigningInFromAGuestSessionSendsItSoTheGuestsPlanMovesToTheAccount() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(
      currentAccountResult: .success(account),
      emailSignInResult: .success("account-session"))
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "guest-session"))

    await session.restore()
    _ = await session.signInWithEmailCode(email: "learner@zoonk.test", code: "123456")

    XCTAssertEqual(api.emailSignInGuestTokens, ["guest-session"])
    XCTAssertEqual(session.authenticatedSession?.bearerToken, "account-session")
  }

  @MainActor
  func testAppleSubscriptionSynchronizationUpdatesTheCurrentAccount() async {
    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"))
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(account: subscribedAccount, isActive: true)),
      currentAccountResult: .success(makeAccount()))
    let session = makeSession(
      api: api,
      credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let result = await session.synchronizeAppleSubscription(
      signedTransaction: "signed-transaction",
      expectedAccountID: "session-store-test-user")

    XCTAssertEqual(result, .synchronizedActive)
    XCTAssertEqual(api.appleSignedTransactions, ["signed-transaction"])
    XCTAssertEqual(session.state, .signedIn(subscribedAccount))
  }

  @MainActor
  func testASubscriptionChangeReadsWhatItDecidesAgainWithNoScreenOpen() async {
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(
          account: makeAccount(
            subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active")),
          isActive: true)),
      currentAccountResult: .success(makeAccount()))
    let session = makeSession(
      api: api,
      credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()
    let cache = AppCache(session: session)
    var reads = 0
    let allowance: Resource<Int> = cache.resource(
      audience: .signedIn, domains: [.userSubscription]
    ) { _ in
      reads += 1
      return reads
    }
    await allowance.load()

    _ = await session.synchronizeAppleSubscription(
      signedTransaction: "signed-transaction",
      expectedAccountID: "session-store-test-user")
    await allowance.load()

    XCTAssertEqual(reads, 2, "Plus shows without waiting for the old read to go stale")
  }

  @MainActor
  func testAppleSynchronizationDoesNotTreatAnotherProviderAsAnActiveAppStorePurchase() async {
    let googleAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "google", status: "active"))
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(account: googleAccount, isActive: false)),
      currentAccountResult: .success(googleAccount))
    let session = makeSession(
      api: api,
      credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let result = await session.synchronizeAppleSubscription(
      signedTransaction: "expired-signed-transaction",
      expectedAccountID: "session-store-test-user")

    XCTAssertEqual(result, .synchronizedInactive)
    XCTAssertEqual(session.state, .signedIn(googleAccount))
  }

  @MainActor
  func testUnauthorizedAppleSubscriptionSynchronizationClearsTheSession() async {
    let credentialStore = SessionCredentialStoreSpy(token: "stored-session")
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .failure(.unauthorized),
      currentAccountResult: .success(makeAccount()))
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()

    let result = await session.synchronizeAppleSubscription(
      signedTransaction: "signed-transaction",
      expectedAccountID: "session-store-test-user")

    XCTAssertEqual(result, .authenticationRequired)
    XCTAssertEqual(session.state, .signedOut(sessionEnded: true))
    XCTAssertNil(credentialStore.token)
  }

  @MainActor
  func testFailedAppleSubscriptionSynchronizationKeepsTheSignedInAccount() async {
    for (error, expected) in [
      (AccountAPIError.network, AccountSubscriptionSynchronizationResult.failed),
      (.accountMismatch, .accountMismatch), (.invalidAppStorePurchase, .invalidPurchase),
    ] {
      let account = makeAccount()
      let api = SessionStoreAPIStub(
        appleSubscriptionResult: .failure(error),
        currentAccountResult: .success(account))
      let session = makeSession(
        api: api,
        credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
      await session.restore()

      let result = await session.synchronizeAppleSubscription(
        signedTransaction: "signed-transaction",
        expectedAccountID: "session-store-test-user")

      XCTAssertEqual(result, expected)
      XCTAssertEqual(session.state, .signedIn(account))
    }
  }

  @MainActor
  func testAppleSubscriptionSynchronizationDoesNotUseAnotherAccountsSession() async {
    let account = makeAccount(userID: "account-b")
    let api = SessionStoreAPIStub(currentAccountResult: .success(account))
    let session = makeSession(
      api: api,
      credentialStore: SessionCredentialStoreSpy(token: "account-b-session"))
    await session.restore()

    let result = await session.synchronizeAppleSubscription(
      signedTransaction: "account-a-signed-transaction",
      expectedAccountID: "account-a")

    XCTAssertEqual(result, .accountMismatch)
    XCTAssertEqual(api.appleSignedTransactions, [])
    XCTAssertEqual(session.state, .signedIn(account))
  }

  /// Otherwise a learner who just got Plus elsewhere pays for it twice.
  @MainActor
  func testRefreshShowsPlusBoughtElsewhereWhileAnotherReadIsOnItsWay() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let session = await restoredSession(api)
    let (earlierRead, earlierTask) = await startRead(of: session, api)

    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "google", status: "active"))
    api.currentAccountHandler = { _ in subscribedAccount }
    let refreshed = await session.refreshAccount()

    XCTAssertEqual(refreshed, subscribedAccount)

    earlierRead.resume(returning: makeAccount())
    await earlierTask.value

    XCTAssertEqual(session.account, subscribedAccount)
  }

  @MainActor
  func testAReadSentBeforeAPhotoChangedNeverBringsTheOldOneBack() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let session = await restoredSession(api)
    let (earlierRead, earlierTask) = await startRead(of: session, api)

    session.showPhoto("https://zoonk.test/new.webp")
    earlierRead.resume(returning: makeAccount())
    await earlierTask.value

    XCTAssertEqual(session.account?.user.image, "https://zoonk.test/new.webp")
  }

  @MainActor
  func testRefreshRefusedForAnOldSignInKeepsTheNewerOne() async {
    let credentialStore = SessionCredentialStoreSpy(token: "stored-session")
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()

    api.currentAccountHandler = { _ in
      credentialStore.token = "newer-session"
      throw AccountAPIError.unauthorized
    }
    let refreshed = await session.refreshAccount()

    XCTAssertNil(refreshed)
    XCTAssertEqual(credentialStore.token, "newer-session")
  }

  @MainActor
  func testAppleSubscriptionSynchronizationWinsAgainstAnEarlierCredentialRefresh() async {
    let freeAccount = makeAccount()
    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"))
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(account: subscribedAccount, isActive: true)),
      currentAccountResult: .success(freeAccount))
    let session = await restoredSession(api)
    let (credentialRefresh, refreshTask) = await startRead(of: session, api)

    let result = await session.synchronizeAppleSubscription(
      signedTransaction: "signed-transaction",
      expectedAccountID: "session-store-test-user")
    credentialRefresh.resume(returning: freeAccount)
    await refreshTask.value

    XCTAssertEqual(result, .synchronizedActive)
    XCTAssertEqual(session.state, .signedIn(subscribedAccount))
  }

  @MainActor
  func testAppleSubscriptionSynchronizationWinsAgainstALaterCredentialRefresh() async {
    let freeAccount = makeAccount()
    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"))
    let appleSynchronization = RequestGate<AppleSubscriptionSynchronization>()
    let api = SessionStoreAPIStub(currentAccountResult: .success(freeAccount))
    api.appleSubscriptionHandler = { _, _ in
      try await appleSynchronization.load()
    }
    let session = makeSession(
      api: api,
      credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let synchronizationTask = Task {
      await session.synchronizeAppleSubscription(
        signedTransaction: "signed-transaction",
        expectedAccountID: "session-store-test-user")
    }
    await appleSynchronization.waitUntilStarted()

    let (credentialRefresh, refreshTask) = await startRead(of: session, api)

    appleSynchronization.resume(
      returning: AppleSubscriptionSynchronization(
        account: subscribedAccount,
        isActive: true))
    let result = await synchronizationTask.value
    credentialRefresh.resume(returning: freeAccount)
    await refreshTask.value

    XCTAssertEqual(result, .synchronizedActive)
    XCTAssertEqual(session.state, .signedIn(subscribedAccount))
  }

  @MainActor
  func testProfileUpdateWinsAgainstAnEarlierAppleSubscriptionSynchronization() async {
    let freeAccount = makeAccount()
    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"))
    let updatedAccount = makeAccount(name: "Updated learner")
    let appleSynchronization = RequestGate<AppleSubscriptionSynchronization>()
    let api = SessionStoreAPIStub(
      currentAccountResult: .success(freeAccount),
      updateProfileResult: .success(updatedAccount))
    api.appleSubscriptionHandler = { _, _ in
      try await appleSynchronization.load()
    }
    let session = makeSession(
      api: api,
      credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let synchronizationTask = Task {
      await session.synchronizeAppleSubscription(
        signedTransaction: "signed-transaction",
        expectedAccountID: "session-store-test-user")
    }
    await appleSynchronization.waitUntilStarted()

    let didUpdateProfile = await session.updateProfile(
      name: "Updated learner",
      username: "learner")
    appleSynchronization.resume(
      returning: AppleSubscriptionSynchronization(
        account: subscribedAccount,
        isActive: true))
    let result = await synchronizationTask.value

    XCTAssertEqual(didUpdateProfile, .saved)
    XCTAssertEqual(result, .synchronizedActive)
    XCTAssertEqual(session.state, .signedIn(updatedAccount))
  }

  @MainActor
  func testLaterAppleSubscriptionSynchronizationWinsAgainstAnEarlierProfileResponse() async {
    let freeAccount = makeAccount()
    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"))
    let profileUpdate = RequestGate<CurrentAccount>()
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(account: subscribedAccount, isActive: true)),
      currentAccountResult: .success(freeAccount))
    api.updateProfileHandler = { _, _, _ in try await profileUpdate.load() }
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let profileTask = Task {
      await session.updateProfile(name: "Updated learner", username: "learner")
    }
    await profileUpdate.waitUntilStarted()
    let synchronized = await session.synchronizeAppleSubscription(
      signedTransaction: "signed-transaction", expectedAccountID: freeAccount.user.id)
    profileUpdate.resume(returning: makeAccount(name: "Updated learner"))
    let saved = await profileTask.value

    XCTAssertEqual(saved, .dropped)
    XCTAssertEqual(synchronized, .synchronizedActive)
    XCTAssertEqual(session.state, .signedIn(subscribedAccount))
    XCTAssertFalse(session.isWorking)
  }

  @MainActor
  func testLaterAppleSubscriptionSynchronizationWinsAgainstDeletionReconciliation() async {
    let freeAccount = makeAccount()
    let subscribedAccount = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"))
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(account: subscribedAccount, isActive: true)),
      currentAccountResult: .success(freeAccount))
    api.deletionHandler = { _, _, _ in throw AccountAPIError.network }
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()
    let reconciliation = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { _ in try await reconciliation.load() }

    let deletionTask = Task {
      await session.deleteAccount(reauthorizedEmail: freeAccount.user.email, code: "123456")
    }
    await reconciliation.waitUntilStarted()
    let synchronized = await session.synchronizeAppleSubscription(
      signedTransaction: "signed-transaction", expectedAccountID: freeAccount.user.id)
    reconciliation.resume(returning: freeAccount)
    let result = await deletionTask.value

    XCTAssertEqual(result, .failed(.network))
    XCTAssertEqual(synchronized, .synchronizedActive)
    XCTAssertEqual(session.state, .signedIn(subscribedAccount))
    XCTAssertFalse(session.isWorking)
  }

  @MainActor
  func testExpiringAnOldSessionPreservesANewerSynchronizedCredential() async throws {
    let accountA = makeAccount(userID: "account-a")
    let accountB = makeAccount(userID: "account-b")
    let credentialStore = SessionCredentialStoreSpy(token: "account-a-session")
    let api = SessionStoreAPIStub(currentAccountResult: .success(accountA))
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()
    let expiredSession = try XCTUnwrap(session.authenticatedSession)

    credentialStore.token = "account-b-session"
    api.currentAccountResult = .success(accountB)
    await session.expire(expiredSession)

    XCTAssertEqual(credentialStore.token, "account-b-session")
    XCTAssertEqual(credentialStore.deleteCallCount, 0)
    XCTAssertEqual(session.account?.user.id, "account-b")
    XCTAssertEqual(session.authenticatedSession?.bearerToken, "account-b-session")
  }

  @MainActor
  func testExpiredSessionWinsAgainstALateProfileResponse() async throws {
    let account = makeAccount()
    let updatedAccount = makeAccount(name: "Updated learner")
    let profileUpdate = RequestGate<CurrentAccount>()
    let credentialStore = SessionCredentialStoreSpy(token: "stored-session")
    let api = SessionStoreAPIStub(currentAccountResult: .success(account))
    api.updateProfileHandler = { _, _, _ in
      try await profileUpdate.load()
    }
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()
    let expiredSession = try XCTUnwrap(session.authenticatedSession)

    let updateTask = Task {
      await session.updateProfile(name: "Updated learner", username: "learner")
    }
    await profileUpdate.waitUntilStarted()
    await session.expire(expiredSession)
    profileUpdate.resume(returning: updatedAccount)

    let didUpdateProfile = await updateTask.value

    XCTAssertEqual(didUpdateProfile, .dropped)
    XCTAssertEqual(session.state, .signedOut(sessionEnded: true))
    XCTAssertNil(session.authenticatedSession)
  }

  @MainActor
  func testNewKeychainAccountWinsAgainstAppleSynchronizationForThePreviousAccount() async {
    let accountA = makeAccount(userID: "account-a")
    let accountASubscription = makeAccount(
      subscription: AccountSubscription(plan: "plus", provider: "apple", status: "active"),
      userID: "account-a")
    let accountB = makeAccount(userID: "account-b")
    let credentialStore = SessionCredentialStoreSpy(token: "account-a-session")
    let api = SessionStoreAPIStub(
      appleSubscriptionResult: .success(
        AppleSubscriptionSynchronization(account: accountASubscription, isActive: true)),
      currentAccountResult: .success(accountA))
    let session = makeSession(api: api, credentialStore: credentialStore)
    await session.restore()

    let credentialRefresh = RequestGate<CurrentAccount>()
    credentialStore.token = "account-b-session"
    api.currentAccountHandler = { token in
      XCTAssertEqual(token, "account-b-session")
      return try await credentialRefresh.load()
    }
    let refreshTask = Task {
      await session.reconcileSynchronizedCredential()
    }
    await credentialRefresh.waitUntilStarted()

    let result = await session.synchronizeAppleSubscription(
      signedTransaction: "account-a-signed-transaction",
      expectedAccountID: "account-a")
    credentialRefresh.resume(returning: accountB)
    await refreshTask.value

    XCTAssertEqual(result, .synchronizedActive)
    XCTAssertEqual(session.state, .signedIn(accountB))
  }

  @MainActor
  func testLaunchReadsStartWithTheStoredTokenAndSurviveItsValidation() async {
    let account = makeAccount()
    let api = SessionStoreAPIStub(currentAccountResult: .success(account))
    let validation = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { _ in try await validation.load() }
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    var readTokens = [String?]()
    let today = AppCache(session: session).resource(audience: .signedIn) { owner in
      readTokens.append(owner?.bearerToken)
      return 1
    }

    let restore = Task { await session.restore() }
    await validation.waitUntilStarted()
    await today.load()

    XCTAssertEqual(today.state, .loaded(1))
    XCTAssertEqual(session.state, .restoring)

    validation.resume(returning: account)
    await restore.value
    await today.load()

    XCTAssertEqual(session.state, .signedIn(account))
    XCTAssertEqual(today.state, .loaded(1))
    XCTAssertEqual(readTokens, ["stored-session"])
  }

  @MainActor
  func testAnUnauthorizedLaunchReadSignsOut() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let validation = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { _ in try await validation.load() }
    let credentials = SessionCredentialStoreSpy(token: "stored-session")
    let session = makeSession(api: api, credentialStore: credentials)
    let today: Resource<Int> = AppCache(session: session).resource(audience: .signedIn) { _ in
      throw APIError.unauthorized
    }

    let restore = Task { await session.restore() }
    await validation.waitUntilStarted()
    await today.load()
    validation.resume(returning: makeAccount())
    await restore.value

    XCTAssertEqual(session.state, .signedOut(sessionEnded: true))
    XCTAssertNil(credentials.token)
    XCTAssertEqual(today.state, .idle)
  }

  @MainActor
  func testLaunchReadsOfAReplacedTokenAreDropped() async {
    let other = makeAccount(userID: "other-user")
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let validation = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { token in
      token == "stored-session" ? try await validation.load() : other
    }
    let credentials = SessionCredentialStoreSpy(token: "stored-session")
    let session = makeSession(api: api, credentialStore: credentials)
    var readTokens = [String?]()
    let today = AppCache(session: session).resource(audience: .signedIn) { owner in
      readTokens.append(owner?.bearerToken)
      return readTokens.count
    }

    let restore = Task { await session.restore() }
    await validation.waitUntilStarted()
    await today.load()
    credentials.token = "other-session"
    validation.resume(returning: makeAccount())
    await restore.value
    await today.load()

    XCTAssertEqual(session.state, .signedIn(other))
    XCTAssertEqual(today.state, .loaded(2))
    XCTAssertEqual(readTokens, ["stored-session", "other-session"])
  }

  @MainActor
  func testANewNameOrUsernameReadsAgainWhatSaysIt() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()
    let cache = AppCache(session: session)
    var reads = 0
    let share: Resource<Int> = cache.resource(audience: .signedIn, domains: [.userSession]) { _ in
      reads += 1
      return reads
    }
    await share.load()

    for (username, read) in [("learner", 2), ("ana_souza", 3), ("ana_souza", 3)] {
      let saved = makeAccount(name: "Ana Souza", username: username)
      api.updateProfileHandler = { _, _, _ in saved }
      _ = await session.updateProfile(name: "Ana Souza", username: username)
      await share.load()
      XCTAssertEqual(share.state, .loaded(read))
    }

    XCTAssertEqual(api.profileUpdates.map(\.name), ["Ana Souza", nil, nil])
  }

  @MainActor
  func testProfileSaveSendsTheNameOnlyWhenItChanged() async {
    let longName = String(repeating: "a", count: ProfileName.maxLength + 50)
    let savedName = " \(longName) "
    let api = SessionStoreAPIStub(
      currentAccountResult: .success(makeAccount(name: savedName)),
      updateProfileResult: .success(makeAccount(name: savedName)))
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let savedUsername = await session.updateProfile(name: longName, username: "new_username")
    let savedNewName = await session.updateProfile(name: "Ana", username: "new_username")

    XCTAssertEqual(savedUsername, .saved)
    XCTAssertEqual(savedNewName, .saved)
    XCTAssertEqual(api.profileUpdates.map(\.name), [nil, "Ana"])
    XCTAssertEqual(api.profileUpdates.map(\.username), ["new_username", "new_username"])
  }

  /// Leaving the editor doesn't take back what the learner saved.
  @MainActor
  func testAProfileSaveGoesOnWhenItsEditorLeaves() async {
    let profileUpdate = RequestGate<CurrentAccount>()
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    // As URLSession does, a request whose task is cancelled never lands.
    api.updateProfileHandler = { _, _, _ in
      let account = try await profileUpdate.load()
      try Task.checkCancellation()
      return account
    }
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()

    let editor = Task { await session.updateProfile(name: "Ana") }
    await profileUpdate.waitUntilStarted()
    editor.cancel()
    profileUpdate.resume(returning: makeAccount(name: "Ana"))
    _ = await editor.value
    for _ in 0..<1_000 where session.account?.user.name != "Ana" {
      await Task.yield()
    }

    XCTAssertEqual(session.account?.user.name, "Ana")
  }

  @MainActor
  func testAPasskeyMovesTheGuestsProgressAndADeletedOneStopsBeingOffered() async {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "guest-session"))
    await session.restore()
    let prompt = PasskeySigningSpy()

    api.passkeySignInResult = .failure(.passkeyDeleted)
    let deleted = await session.signInWithPasskey(prompt)
    XCTAssertEqual(deleted, .passkeyDeleted)
    XCTAssertEqual(
      prompt.forgotten, [DeletedPasskey(credentialId: "theirs", rpId: "zoonk.test")])
    XCTAssertEqual(session.authenticatedSession?.bearerToken, "guest-session")

    api.passkeySignInResult = .success("account-session")
    let signedIn = await session.signInWithPasskey(prompt)
    XCTAssertNil(signedIn)
    XCTAssertEqual(api.passkeySignInGuestTokens, ["guest-session", "guest-session"])
    XCTAssertEqual(session.authenticatedSession?.bearerToken, "account-session")
  }

  @MainActor
  func testAPasskeyGuidedAccessBlocksSaysSoOnlyToSomeoneWhoPressed() async {
    let session = makeSession(
      api: SessionStoreAPIStub(currentAccountResult: .success(makeAccount())),
      credentialStore: SessionCredentialStoreSpy())
    await session.restore()
    let prompt = PasskeySigningSpy()
    prompt.refusal = .guidedAccess

    let pressed = await session.signInWithPasskey(prompt)
    let offered = await session.signInWithPasskey(prompt, isOffer: true)

    XCTAssertEqual(pressed, .guidedAccess)
    XCTAssertNil(offered)
  }

  @MainActor
  func testAPasskeyAnsweredAfterItsPageClosedSignsNobodyIn() async throws {
    let api = SessionStoreAPIStub(currentAccountResult: .success(makeAccount()))
    api.passkeySignInResult = .success("late-session")
    let session = makeSession(api: api, credentialStore: SessionCredentialStoreSpy())
    await session.restore()
    let prompt = PasskeySigningSpy()
    let answered = TestGate()
    prompt.beforeSigning = { await answered.wait() }

    let offer = Task { await session.signInWithPasskey(prompt, isOffer: true) }
    try await waitForTestCondition { prompt.isSigning }
    XCTAssertFalse(session.isWorking, "no button waits for a prompt nobody asked for")
    offer.cancel()
    answered.open()
    _ = await offer.value

    XCTAssertTrue(session.state.isSignedOut)
    XCTAssertEqual(api.passkeySignInGuestTokens, [])
  }

  @MainActor
  private func restoredSession(_ api: SessionStoreAPIStub) async -> SessionStore {
    let session = makeSession(
      api: api, credentialStore: SessionCredentialStoreSpy(token: "stored-session"))
    await session.restore()
    return session
  }

  @MainActor
  private func startRead(of session: SessionStore, _ api: SessionStoreAPIStub) async
    -> (RequestGate<CurrentAccount>, Task<Void, Never>)
  {
    let read = RequestGate<CurrentAccount>()
    api.currentAccountHandler = { _ in try await read.load() }
    let task = Task { await session.reconcileSynchronizedCredential() }
    await read.waitUntilStarted()
    return (read, task)
  }

  @MainActor
  private func makeSession(
    api: any AccountAPIClient = SessionStoreAPIStub(),
    credentialStore: SessionCredentialStoreSpy,
    googleAuthentication: GoogleAuthenticationSpy = GoogleAuthenticationSpy()
  ) -> SessionStore {
    SessionStore(
      api: api,
      credentialStore: credentialStore,
      googleAuthentication: googleAuthentication)
  }

  @MainActor
  private func makeAccount(
    name: String = "Learner",
    subscription: AccountSubscription? = nil,
    userID: String = "session-store-test-user",
    username: String = "learner"
  ) -> CurrentAccount {
    CurrentAccount(
      account: AccountAccess(
        deletion: AccountDeletionRequirements(hasAppleAccount: false),
        subscription: subscription),
      user: AccountUser(
        email: "learner@zoonk.test",
        id: userID,
        image: nil,
        name: name,
        username: username))
  }
}

private final class SessionStoreAPIStub: AccountAPIClient, @unchecked Sendable {
  private(set) var appleSignedTransactions = [String]()
  var appleSubscriptionResult: Result<AppleSubscriptionSynchronization, AccountAPIError> = .failure(
    .invalidResponse)
  var appleSubscriptionHandler:
    (@MainActor (String, String) async throws -> AppleSubscriptionSynchronization)?
  var currentAccountResult: Result<CurrentAccount, AccountAPIError> = .failure(.invalidResponse)
  var currentAccountError: Error?
  var currentAccountHandler: (@MainActor (String) async throws -> CurrentAccount)?
  var emailSignInResult: Result<String, AccountAPIError> = .failure(.invalidResponse)
  var guestSignInResult: Result<String, AccountAPIError> = .failure(.invalidResponse)
  var emailCodeRequests = [String]()
  var passkeySignInResult: Result<String, AccountAPIError> = .failure(.invalidResponse)
  private(set) var passkeySignInGuestTokens = [String?]()
  var emailSignInGuestTokens = [String?]()
  var emailCodeHandler: (@MainActor (String) async throws -> Void)?
  var deletionHandler:
    (
      @MainActor (String, AppleSignInCredentials?, EmailReauthenticationCredentials?) async throws
        -> AccountDeletionResponse
    )?
  var emailCodeResult: Result<Void, AccountAPIError> = .failure(.invalidResponse)
  var signOutResult: Result<Void, AccountAPIError> = .failure(.invalidResponse)
  var updateProfileHandler: (@MainActor (String, String?, String?) async throws -> CurrentAccount)?
  var updateProfileResult: Result<CurrentAccount, AccountAPIError> = .failure(.invalidResponse)
  private(set) var profileUpdates = [(name: String?, username: String?)]()

  init(
    appleSubscriptionResult: Result<AppleSubscriptionSynchronization, AccountAPIError> = .failure(
      .invalidResponse),
    currentAccountResult: Result<CurrentAccount, AccountAPIError> = .failure(.invalidResponse),
    emailSignInResult: Result<String, AccountAPIError> = .failure(.invalidResponse),
    signOutResult: Result<Void, AccountAPIError> = .failure(.invalidResponse),
    updateProfileResult: Result<CurrentAccount, AccountAPIError> = .failure(.invalidResponse)
  ) {
    self.appleSubscriptionResult = appleSubscriptionResult
    self.currentAccountResult = currentAccountResult
    self.emailSignInResult = emailSignInResult
    self.signOutResult = signOutResult
    self.updateProfileResult = updateProfileResult
  }

  func synchronizeAppleSubscription(
    token: String,
    signedTransaction: String
  ) async throws -> AppleSubscriptionSynchronization {
    appleSignedTransactions.append(signedTransaction)

    if let appleSubscriptionHandler {
      return try await appleSubscriptionHandler(token, signedTransaction)
    }

    return try appleSubscriptionResult.get()
  }

  func getCurrentAccount(token: String) async throws -> CurrentAccount {
    if let currentAccountHandler {
      return try await currentAccountHandler(token)
    }

    if let currentAccountError {
      throw currentAccountError
    }

    return try currentAccountResult.get()
  }

  func signInWithEmailCode(email: String, code: String, guestToken: String?) async throws
    -> String
  {
    emailSignInGuestTokens.append(guestToken)
    return try emailSignInResult.get()
  }

  func signInAsGuest() async throws -> String {
    try guestSignInResult.get()
  }

  func startPasskeySignIn() async throws -> PasskeyAttempt {
    PasskeyAttempt(attemptToken: "attempt", requestJson: #"{"rpId":"zoonk.test"}"#)
  }

  func signInWithPasskey(_ responseJson: String, attemptToken: String, guestToken: String?)
    async throws -> String
  {
    passkeySignInGuestTokens.append(guestToken)
    return try passkeySignInResult.get()
  }

  func sendEmailCode(email: String) async throws {
    emailCodeRequests.append(email)
    if let emailCodeHandler { return try await emailCodeHandler(email) }
    try emailCodeResult.get()
  }

  func deleteAccount(
    token: String, appleCredentials: AppleSignInCredentials?,
    emailCredentials: EmailReauthenticationCredentials?
  ) async throws -> AccountDeletionResponse {
    if let deletionHandler {
      return try await deletionHandler(token, appleCredentials, emailCredentials)
    }
    throw AccountAPIError.invalidResponse
  }

  func signOut(token: String) async throws {
    try signOutResult.get()
  }

  func updateProfile(token: String, name: String?, username: String?) async throws
    -> CurrentAccount
  {
    profileUpdates.append((name, username))

    if let updateProfileHandler {
      return try await updateProfileHandler(token, name, username)
    }

    return try updateProfileResult.get()
  }
}

@MainActor
private final class RequestGate<Value: Sendable> {
  private var requestContinuation: TestContinuation<Value>?
  private var startedContinuation: TestContinuation<Void>?

  func load() async throws -> Value {
    try await withTestContinuation { continuation in
      requestContinuation = continuation
      startedContinuation?.resume()
      startedContinuation = nil
    }
  }

  func waitUntilStarted(file: StaticString = #filePath, line: UInt = #line) async {
    guard requestContinuation == nil else {
      return
    }

    await withTestVoidContinuation(file: file, line: line) { continuation in
      startedContinuation = continuation
    }
  }

  func resume(returning value: Value) {
    requestContinuation?.resume(returning: value)
    requestContinuation = nil
  }
}

@MainActor
private final class PasskeySigningSpy: PasskeyPrompting {
  let canCreate = true
  let deviceName = "iPhone"
  var beforeSigning: () async -> Void = {}
  var refusal: PasskeyPromptError?
  private(set) var forgotten = [DeletedPasskey]()
  private(set) var isSigning = false

  func create(requestJson: String) async throws(PasskeyPromptError) -> String { throw .failed }

  func sign(requestJson: String, onlyIfHere: Bool) async throws(PasskeyPromptError) -> String {
    isSigning = true
    await beforeSigning()
    if let refusal { throw refusal }
    return #"{"id":"theirs"}"#
  }

  func forget(_ passkey: DeletedPasskey) {
    forgotten.append(passkey)
  }
}

@MainActor
private final class GoogleAuthenticationSpy: GoogleAuthenticating {
  private(set) var signOutCallCount = 0
  let isAvailable = false

  func handle(_ url: URL) {}

  func signOut() {
    signOutCallCount += 1
  }
}

private enum SessionCredentialStoreSpyError: Error {
  case deletionFailed
}

@MainActor
private final class SessionCredentialStoreSpy: SessionCredentialStoring {
  private(set) var deleteCallCount = 0
  private(set) var savedTokens = [String]()
  var deleteError: Error?
  var token: String?

  init(token: String? = nil) {
    self.token = token
  }

  func delete() throws {
    deleteCallCount += 1

    if let deleteError {
      throw deleteError
    }

    token = nil
  }

  func read() throws -> String? {
    token
  }

  func save(_ token: String) throws {
    savedTokens.append(token)
    self.token = token
  }
}
