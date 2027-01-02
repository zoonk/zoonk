import Foundation
import Observation

/// A bearer token belongs to one account, so the token is the identity: a restored session is the
/// same before and after `GET /me` names its account.
public struct AuthenticatedSession: Hashable, Sendable {
  /// How a request carries the token.
  public enum Door: String, Codable, Sendable {
    case account
    /// What one message's link holds: it opens that message alone, asks for no code and is never kept
    /// as somebody signed in.
    case message
    /// A session a school gave a child or a family.
    case school
  }

  public let bearerToken: String
  public let door: Door

  public init(bearerToken: String, door: Door = .account) {
    self.bearerToken = bearerToken
    self.door = door
  }
}

@MainActor
@Observable
public final class SessionStore {
  /// Why the saved account didn't load. How a request ended is its answer, for the page that asked.
  public private(set) var failure: AccountFailure?
  public private(set) var isWorking = false
  public private(set) var state = AccountSessionState.restoring {
    didSet {
      if oldValue.account?.account.subscription != account?.account.subscription {
        subscriptionChanged?()
      }

      if let id = account?.user.id, id != oldValue.account?.user.id {
        buddyTabMemory?.keepOnly(id)
      }

      if let user = account?.user, oldValue.account?.user.id == user.id,
        oldValue.account?.user.name != user.name
          || oldValue.account?.user.username != user.username
      {
        profileChanged?()
      }
    }
  }
  /// A purchase, a restore, a web cancellation, StoreKit's updates and the account refresh all
  /// change it here, with or without a window open.
  @ObservationIgnored public var subscriptionChanged: (@MainActor () -> Void)?
  /// The same learner's name or username changed, here or on another device.
  @ObservationIgnored public var profileChanged: (@MainActor () -> Void)?
  /// A read of the account brought another photo than the one shown here.
  @ObservationIgnored public var photoChangedElsewhere: (@MainActor () -> Void)?
  /// A guest logged in or signed up, given both account ids: what this device keeps for the guest is
  /// the account's now, as what the server keeps is.
  @ObservationIgnored public var guestSignedIn:
    (@MainActor (_ guest: String, _ account: String) -> Void)?

  private let api: any AccountAPIClient
  private let credentialStore: any SessionCredentialStoring
  public let googleAuthentication: any GoogleAuthenticating
  private let buddyTabMemory: BuddyTabMemory?
  private let lastLogin: LastLoginMemory?
  private let launchToken: String?
  private let skipsCredentialReconciliation: Bool
  private var interactiveOperationRevision = UUID()
  private var accountRefreshRevision = UUID()
  private var workingOperationRevision: UUID?
  private var isReconciling = false
  private var didRestore = false
  private var token: String?
  /// The Keychain's token while launch validates it, so the launch reads start alongside `GET /me`.
  private var restoringToken: String?

  private enum StoredCredentialValidation {
    case active(CurrentAccount)
    case cancelled
    case unauthorized
    case unavailable
  }

  private enum AccountDeletionReconciliation {
    case accountExists
    case notNeeded
    case signedOut
    case unavailable
  }

  public init(
    api: any AccountAPIClient,
    credentialStore: any SessionCredentialStoring,
    googleAuthentication: any GoogleAuthenticating,
    skipsCredentialReconciliation: Bool = false,
    buddyTabMemory: BuddyTabMemory? = nil,
    lastLogin: LastLoginMemory? = nil
  ) {
    self.api = api
    self.credentialStore = credentialStore
    self.googleAuthentication = googleAuthentication
    self.skipsCredentialReconciliation = skipsCredentialReconciliation
    self.buddyTabMemory = buddyTabMemory
    self.lastLogin = lastLogin
    launchToken = buddyTabMemory == nil ? nil : try? credentialStore.read()
  }

  public var account: CurrentAccount? {
    state.account
  }

  public var rememberedBuddyTab: RememberedBuddyTab? {
    if let id = account?.user.id {
      return buddyTabMemory?.tab(for: id)
    }

    guard state == .restoring, let stored = restoringToken ?? (didRestore ? nil : launchToken)
    else {
      return nil
    }

    return buddyTabMemory?.tab(forSessionToken: stored)
  }

  public func rememberBuddyTab(_ tab: RememberedBuddyTab, accountID: String) {
    guard account?.user.id == accountID, let token else { return }
    buddyTabMemory?.remember(tab, accountID: accountID, sessionToken: token)
  }

  public var authenticatedSession: AuthenticatedSession? {
    if account != nil, let token {
      return AuthenticatedSession(bearerToken: token)
    }

    guard state == .restoring, let restoringToken else {
      return nil
    }

    return AuthenticatedSession(bearerToken: restoringToken)
  }

  /// Only when memory and the Keychain still hold that session, so a late response never deletes a
  /// newer credential from another device.
  public func expire(_ authenticatedSession: AuthenticatedSession) async {
    guard self.authenticatedSession == authenticatedSession else {
      return
    }

    do {
      guard try credentialStore.read() == authenticatedSession.bearerToken else {
        guard !isReconciling else {
          return
        }

        isReconciling = true
        defer { isReconciling = false }
        _ = await loadLatestCredential()
        return
      }
    } catch {
      failure = .network
      state = .unavailable
      return
    }

    markInteractiveOperationStarted()
    _ = clearLocalSession(sessionEnded: true)
  }

  public var lastLoginMethod: LoginMethod? {
    lastLogin?.method
  }

  public var isGoogleSignInAvailable: Bool {
    googleAuthentication.isAvailable
  }

  public static func restored(
    account: CurrentAccount? = nil,
    api: any AccountAPIClient,
    googleAuthentication: any GoogleAuthenticating
  ) -> SessionStore {
    let token = account == nil ? nil : "preview-session"
    let store = SessionStore(
      api: api,
      credentialStore: InMemorySessionCredentialStore(token: token),
      googleAuthentication: googleAuthentication,
      skipsCredentialReconciliation: true)
    store.didRestore = true
    store.token = token

    if let account {
      store.state = .signedIn(account)
    } else {
      store.state = .signedOut(sessionEnded: false)
    }

    return store
  }

  public func restore() async {
    guard !skipsCredentialReconciliation, !didRestore, !isReconciling, !isWorking else {
      return
    }

    didRestore = true
    isReconciling = true
    state = .restoring
    failure = nil
    defer {
      isReconciling = false
      restoringToken = nil
    }

    if !(await loadLatestCredential()) {
      didRestore = false
    }
  }

  public func retryRestore() async {
    guard !isReconciling, !isWorking else {
      return
    }

    isReconciling = true
    let workingRevision = startWorkingOperation()
    failure = nil
    defer {
      isReconciling = false
      finishWorkingOperation(workingRevision)
    }

    _ = await loadLatestCredential()
  }

  public func reconcileSynchronizedCredential() async {
    guard !skipsCredentialReconciliation, didRestore, !isReconciling, !isWorking else {
      return
    }

    isReconciling = true
    defer { isReconciling = false }

    _ = await loadLatestCredential()
  }

  /// The account as the server has it now, even while another read of it is on its way, so a
  /// purchase never starts from an older one. Nil without an answer for the current sign-in.
  public func refreshAccount() async -> CurrentAccount? {
    guard let authenticatedSession else { return nil }

    let revision = accountRefreshRevision
    let validation = await validateStoredCredential(authenticatedSession.bearerToken)

    guard isCurrentAccountSession(authenticatedSession), accountRefreshRevision == revision else {
      return nil
    }

    accountRefreshRevision = UUID()
    applyStoredCredentialValidation(validation, token: authenticatedSession.bearerToken)

    guard case .active(let account) = validation else { return nil }
    return account
  }

  public func showPhoto(_ image: String?) {
    guard var account, account.user.image != image else { return }

    account.user.image = image
    state = .signedIn(account)
  }

  public func sendEmailCode(email: String) async -> AccountFailure? {
    markInteractiveOperationStarted()
    let workingRevision = startWorkingOperation()
    defer { finishWorkingOperation(workingRevision) }

    do {
      try await api.sendEmailCode(email: email)
      return nil
    } catch {
      return getEmailCodeFailure(error)
    }
  }

  public func sendAccountEmailCode() async -> EmailCodeDelivery {
    guard let authenticatedSession, let account else { return .dropped }

    markInteractiveOperationStarted()
    let revision = interactiveOperationRevision
    let workingRevision = startWorkingOperation()
    defer { finishWorkingOperation(workingRevision) }

    do {
      try await api.sendEmailCode(email: account.user.email)
      return isCurrentAccountSession(authenticatedSession) ? .sent : .dropped
    } catch {
      guard isCurrentAccountOperation(authenticatedSession, revision: revision) else {
        return .dropped
      }
      return .failed(getEmailCodeFailure(error))
    }
  }

  public func signInWithEmailCode(email: String, code: String) async -> AccountFailure? {
    await signIn(.email) { [api] guestToken in
      try await api.signInWithEmailCode(email: email, code: code, guestToken: guestToken)
    }
  }

  /// True once a session exists. A session that starts while the guest is being made stays, and
  /// the guest goes unused.
  public func continueAsGuest() async -> Bool {
    guard state.isSignedOut, !isReconciling else {
      return authenticatedSession != nil
    }

    markInteractiveOperationStarted()
    let workingRevision = startWorkingOperation()
    defer { finishWorkingOperation(workingRevision) }

    do {
      let token = try await api.signInAsGuest()
      let account = try await api.getCurrentAccount(token: token)

      guard state.isSignedOut else {
        return authenticatedSession != nil
      }
      guard try credentialStore.read() == nil else {
        _ = await loadLatestCredential()
        return authenticatedSession != nil
      }

      try credentialStore.save(token)
      self.token = token
      failure = nil
      state = .signedIn(account)
      return true
    } catch {
      return false
    }
  }

  public func signInWithApple(_ credentials: AppleSignInCredentials) async -> AccountFailure? {
    await signIn(.apple) { [api] guestToken in
      try await api.signInWithApple(credentials, guestToken: guestToken)
    }
  }

  public func signInWithGoogle(
    acquireToken: @escaping @MainActor () async throws -> String
  ) async -> AccountFailure? {
    await signIn(.google) { [api] guestToken in
      let identityToken = try await acquireToken()
      return try await api.signInWithGoogle(idToken: identityToken, guestToken: guestToken)
    }
  }

  /// `isOffer` when the page asks by itself: the prompt then shows only to someone with a passkey on
  /// this device, no button waits for it, and it fails in silence until they pick one.
  public func signInWithPasskey(
    _ prompt: any PasskeyPrompting, isOffer: Bool = false
  ) async -> AccountFailure? {
    let workingRevision = isOffer ? nil : startWorkingOperation()
    defer {
      if let workingRevision {
        finishWorkingOperation(workingRevision)
      }
    }

    let attempt: PasskeyAttempt
    let responseJson: String

    do {
      attempt = try await api.startPasskeySignIn()
      responseJson = try await prompt.sign(requestJson: attempt.requestJson, onlyIfHere: isOffer)
    } catch PasskeyPromptError.canceled {
      return nil
    } catch PasskeyPromptError.failed {
      return isOffer ? nil : .passkeyUnavailable
    } catch PasskeyPromptError.guidedAccess {
      return isOffer ? nil : .guidedAccess
    } catch {
      return isOffer ? nil : getFailure(error)
    }

    guard !Task.isCancelled else {
      return nil
    }

    let failure = await signIn(.passkey) { [api] guestToken in
      try await api.signInWithPasskey(
        responseJson, attemptToken: attempt.attemptToken, guestToken: guestToken)
    }

    if failure == .passkeyDeleted {
      lastLogin?.forgetPasskey()

      if let passkey = DeletedPasskey(
        requestJson: attempt.requestJson, responseJson: responseJson)
      {
        prompt.forget(passkey)
      }
    }

    return failure
  }

  /// Nil once they're signed in, or after a cancel. It finishes even when the page that asked goes
  /// away: the server may have moved a guest's plan to the account already.
  private func signIn(
    _ method: LoginMethod,
    _ requestToken: @escaping @MainActor (_ guestToken: String?) async throws -> String
  ) async -> AccountFailure? {
    markInteractiveOperationStarted()
    let workingRevision = startWorkingOperation()
    let guestToken = token
    let guestID = account?.user.id

    return await Task {
      defer { finishWorkingOperation(workingRevision) }

      do {
        try await completeSignIn(token: requestToken(guestToken), guestID: guestID)
        lastLogin?.remember(method)
        return nil
      } catch GoogleAuthenticationError.canceled {
        return nil
      } catch GoogleAuthenticationError.guidedAccess {
        return .guidedAccess
      } catch {
        googleAuthentication.signOut()
        return getFailure(error)
      }
    }.value
  }

  public func handleGoogleSignInURL(_ url: URL) {
    googleAuthentication.handle(url)
  }

  /// What profile setup offers a new account; nil when every one is taken or it didn't load.
  public func usernameSuggestion() async -> String? {
    guard let authenticatedSession else {
      return nil
    }

    return try? await api.getUsernameSuggestion(token: authenticatedSession.bearerToken)
  }

  /// Nil when the check didn't answer; saving decides then.
  public func isUsernameAvailable(_ username: String) async -> Bool? {
    try? await api.isUsernameAvailable(username)
  }

  /// A nil `username` keeps the current one. Sends the name only when it changed, so a name saved
  /// before the length limit doesn't block a username change. It saves even when the editor that
  /// asked goes away first; how it ended is that editor's to say.
  public func updateProfile(name: String, username: String? = nil) async -> ProfileSave {
    await Task { await self.saveProfile(name: name, username: username) }.value
  }

  private func saveProfile(name: String, username: String?) async -> ProfileSave {
    guard let authenticatedSession else {
      return .dropped
    }

    let changedName = ProfileName.isChange(name, saved: account?.user.name ?? "") ? name : nil
    guard changedName != nil || username != nil else {
      return .saved
    }

    markInteractiveOperationStarted()
    let profileRevision = interactiveOperationRevision
    let profileRefreshRevision = accountRefreshRevision
    let workingRevision = startWorkingOperation()
    defer { finishWorkingOperation(workingRevision) }

    do {
      let updatedAccount = try await api.updateProfile(
        token: authenticatedSession.bearerToken,
        name: changedName,
        username: username)

      guard
        self.authenticatedSession == authenticatedSession,
        interactiveOperationRevision == profileRevision,
        accountRefreshRevision == profileRefreshRevision
      else {
        return .dropped
      }

      state = .signedIn(updatedAccount)
      return .saved
    } catch AccountAPIError.unauthorized {
      await expire(authenticatedSession)
      return .dropped
    } catch {
      guard
        self.authenticatedSession == authenticatedSession,
        interactiveOperationRevision == profileRevision
      else {
        return .dropped
      }

      return .failed(getFailure(error, fallback: .profileSave))
    }
  }

  /// Records Apple's signed transaction on the server before StoreKit finishes it.
  public func synchronizeAppleSubscription(
    signedTransaction: String,
    expectedAccountID: String?
  ) async -> AccountSubscriptionSynchronizationResult {
    guard let expectedAccountID else {
      return .authenticationRequired
    }

    guard let account, let token else {
      return .authenticationRequired
    }

    guard account.user.id == expectedAccountID else {
      return .accountMismatch
    }

    let authenticatedSession = AuthenticatedSession(bearerToken: token)
    accountRefreshRevision = UUID()
    let synchronizationRevision = accountRefreshRevision

    do {
      let synchronization = try await api.synchronizeAppleSubscription(
        token: token,
        signedTransaction: signedTransaction)

      if isCurrentAccountSession(authenticatedSession),
        accountRefreshRevision == synchronizationRevision
      {
        // A same-session refresh may have started while the server recorded this purchase. Its
        // older account snapshot must not replace the subscription state returned here.
        accountRefreshRevision = UUID()
        failure = nil
        state = .signedIn(synchronization.account)
      }

      return synchronization.isActive ? .synchronizedActive : .synchronizedInactive
    } catch AccountAPIError.accountMismatch {
      return .accountMismatch
    } catch AccountAPIError.invalidAppStorePurchase {
      return .invalidPurchase
    } catch AccountAPIError.unauthorized {
      guard self.token == token else {
        return .authenticationRequired
      }

      _ = clearLocalSession(sessionEnded: true)
      return .authenticationRequired
    } catch {
      return .failed
    }
  }

  /// Revokes the bearer session before clearing local state, so a failed request can be retried and
  /// no other device keeps an unrevoked credential. Finishes even when the page that asked goes away.
  public func signOut() async -> AccountFailure? {
    guard let token else {
      _ = clearLocalSession(sessionEnded: false)
      return nil
    }

    markInteractiveOperationStarted()
    let workingRevision = startWorkingOperation()

    return await Task {
      await revokeSession(token: token, workingRevision: workingRevision)
    }.value
  }

  private func revokeSession(token: String, workingRevision: UUID) async -> AccountFailure? {
    defer { finishWorkingOperation(workingRevision) }

    do {
      try await api.signOut(token: token)
    } catch AccountAPIError.unauthorized {
      _ = clearLocalSession(sessionEnded: false)
      return nil
    } catch {
      return getFailure(error, fallback: .signOut)
    }

    _ = clearLocalSession(sessionEnded: false)
    return nil
  }

  public func deleteAccount() async -> AccountDeletionResult {
    await delete()
  }

  public func deleteAccount(reauthorizedWith credentials: AppleSignInCredentials) async
    -> AccountDeletionResult
  {
    await delete(appleCredentials: credentials)
  }

  /// Uses the original session, so the server consumes the code without the signup-capable login
  /// endpoint.
  public func deleteAccount(
    reauthorizedEmail email: String,
    code: String
  ) async -> AccountDeletionResult {
    await delete(emailCredentials: EmailReauthenticationCredentials(email: email, otp: code))
  }

  /// Finishes even when the page that asked goes away. The account is the one signed in when the
  /// learner confirmed: another may be by the time the work starts.
  private func delete(
    appleCredentials: AppleSignInCredentials? = nil,
    emailCredentials: EmailReauthenticationCredentials? = nil
  ) async -> AccountDeletionResult {
    guard let authenticatedSession else {
      return .dropped
    }

    return await Task {
      await requestDeletion(
        of: authenticatedSession, appleCredentials: appleCredentials,
        emailCredentials: emailCredentials)
    }.value
  }

  private func requestDeletion(
    of authenticatedSession: AuthenticatedSession,
    appleCredentials: AppleSignInCredentials?,
    emailCredentials: EmailReauthenticationCredentials?
  ) async -> AccountDeletionResult {
    markInteractiveOperationStarted()
    let revision = interactiveOperationRevision
    let workingRevision = startWorkingOperation()
    defer { finishWorkingOperation(workingRevision) }

    do {
      let response = try await api.deleteAccount(
        token: authenticatedSession.bearerToken,
        appleCredentials: appleCredentials,
        emailCredentials: emailCredentials)
      guard isCurrentAccountSession(authenticatedSession) else {
        return .dropped
      }
      return completeAccountDeletion(response)
    } catch {
      guard isCurrentAccountOperation(authenticatedSession, revision: revision) else {
        return .dropped
      }

      switch error as? AccountAPIError {
      case .appleCredentialMismatch where appleCredentials != nil:
        return .emailReauthenticationRequired
      case .reauthenticationRequired where emailCredentials == nil:
        return .emailReauthenticationRequired
      case .unauthorized:
        return clearLocalSession(sessionEnded: false) ? .signedOut : .dropped
      default:
        break
      }

      let reconciliation = await reconcileAmbiguousDeletion(
        after: error, session: authenticatedSession, revision: revision)

      guard
        isCurrentAccountOperation(authenticatedSession, revision: revision)
          || reconciliation == .signedOut
      else { return .dropped }

      switch reconciliation {
      case .accountExists where appleCredentials != nil:
        return .emailReauthenticationRequired
      case .signedOut:
        return .signedOut
      case .accountExists, .notNeeded, .unavailable:
        break
      }

      return .failed(getFailure(error, fallback: .accountDeletion))
    }
  }

  /// Validates before persisting, so the app never restores a token that can't load its account.
  private func completeSignIn(token: String, guestID: String?) async throws {
    let account = try await api.getCurrentAccount(token: token)
    try credentialStore.save(token)

    if let guestID, guestID != account.user.id {
      guestSignedIn?(guestID, account.user.id)
    }

    self.token = token
    failure = nil
    state = .signedIn(account)
  }

  /// False while the Keychain still holds the token, so a failed delete never restores a stale
  /// session later.
  private func clearLocalSession(sessionEnded: Bool, credentialIsMissing: Bool = false) -> Bool {
    googleAuthentication.signOut()

    do {
      if !credentialIsMissing {
        try credentialStore.delete()
      }
    } catch {
      failure = .network
      state = .unavailable
      return false
    }

    markInteractiveOperationStarted()
    failure = nil
    token = nil
    buddyTabMemory?.clear()
    state = .signedOut(sessionEnded: sessionEnded)
    return true
  }

  private func completeAccountDeletion(_ response: AccountDeletionResponse)
    -> AccountDeletionResult
  {
    guard clearLocalSession(sessionEnded: false) else {
      return .dropped
    }

    return response.appleAuthorizationRevoked == false
      ? .deletedWithManualAppleRevocation
      : .deleted
  }

  /// Never claims success from an invalid bearer: an unauthorized response signs out, since it can't
  /// prove the deletion committed.
  private func reconcileAmbiguousDeletion(
    after error: Error,
    session: AuthenticatedSession,
    revision: UUID
  ) async -> AccountDeletionReconciliation {
    guard let apiError = error as? AccountAPIError,
      apiError == .network || apiError == .invalidResponse
    else {
      return .notNeeded
    }

    let reconciliationRevision = accountRefreshRevision
    do {
      let account = try await api.getCurrentAccount(token: session.bearerToken)
      guard isCurrentAccountOperation(session, revision: revision),
        accountRefreshRevision == reconciliationRevision
      else { return .unavailable }
      state = .signedIn(account)
      return .accountExists
    } catch AccountAPIError.unauthorized {
      guard isCurrentAccountOperation(session, revision: revision),
        accountRefreshRevision == reconciliationRevision
      else { return .unavailable }
      return clearLocalSession(sessionEnded: false) ? .signedOut : .unavailable
    } catch {
      return .unavailable
    }
  }

  /// Starts again if iCloud synchronized a newer credential while the request was in flight.
  private func loadLatestCredential() async -> Bool {
    do {
      guard let storedToken = try credentialStore.read() else {
        // Coming back to the app checks the Keychain again, which an ended session already emptied.
        return clearLocalSession(
          sessionEnded: state == .signedOut(sessionEnded: true), credentialIsMissing: true)
      }

      if state == .restoring {
        restoringToken = storedToken
      }

      let validationRevision = accountRefreshRevision
      let shown = account?.user
      let validation = await validateStoredCredential(storedToken)

      if case .cancelled = validation {
        return false
      }

      guard try credentialStore.read() == storedToken else {
        return await loadLatestCredential()
      }

      // A photo changed here while it was read is newer than the one it brings.
      if self.token == storedToken,
        validationRevision != accountRefreshRevision || shown?.image != account?.user.image
      {
        return true
      }

      applyStoredCredentialValidation(validation, token: storedToken)

      if let shown, let user = account?.user, user.id == shown.id, user.image != shown.image {
        photoChangedElsewhere?()
      }

      return true
    } catch {
      failure = .network

      if token == nil {
        state = .unavailable
      }

      return true
    }
  }

  private func validateStoredCredential(_ token: String) async -> StoredCredentialValidation {
    do {
      return .active(try await api.getCurrentAccount(token: token))
    } catch is CancellationError {
      return .cancelled
    } catch AccountAPIError.unauthorized {
      return .unauthorized
    } catch {
      return .unavailable
    }
  }

  private func applyStoredCredentialValidation(
    _ validation: StoredCredentialValidation,
    token: String
  ) {
    switch validation {
    case .active(let account):
      self.token = token
      failure = nil
      state = .signedIn(account)
    case .unauthorized:
      _ = clearLocalSession(sessionEnded: true)
    case .unavailable:
      failure = .network

      if self.token == nil {
        state = .unavailable
      }
    case .cancelled:
      break
    }
  }

  /// Busy ownership is independent of result freshness: background mutations can invalidate a response without starting a new user-facing operation.
  private func startWorkingOperation() -> UUID {
    let revision = UUID()
    workingOperationRevision = revision
    isWorking = true
    return revision
  }

  private func finishWorkingOperation(_ revision: UUID) {
    guard workingOperationRevision == revision else { return }
    workingOperationRevision = nil
    isWorking = false
  }

  /// A synchronized credential replacement invalidates results even before foreground reconciliation runs.
  private func isCurrentAccountOperation(_ session: AuthenticatedSession, revision: UUID) -> Bool {
    isCurrentAccountSession(session) && interactiveOperationRevision == revision
  }

  /// Successful delivery or deletion still belongs to this account after a same-session update, while newer credentials remain protected.
  private func isCurrentAccountSession(_ session: AuthenticatedSession) -> Bool {
    authenticatedSession == session && (try? credentialStore.read()) == session.bearerToken
  }

  private func markInteractiveOperationStarted() {
    interactiveOperationRevision = UUID()
    accountRefreshRevision = UUID()
  }

  /// A lost connection is a code that wasn't sent, which says more than "Check your connection".
  private func getEmailCodeFailure(_ error: Error) -> AccountFailure {
    let failure = getFailure(error, fallback: .emailCodeDelivery)
    return failure == .network ? .emailCodeDelivery : failure
  }

  private func getFailure(_ error: Error, fallback: AccountFailure = .signIn) -> AccountFailure {
    guard let apiError = error as? AccountAPIError else {
      return fallback
    }

    switch apiError {
    case .accountMismatch:
      return .accountMismatch
    case .disposableEmail:
      return .disposableEmail
    case .expiredCode:
      return .expiredCode
    case .lockedCode:
      return .lockedCode
    case .invalidCode:
      return .invalidCode
    case .invalidEmail:
      return .invalidEmail
    case .network:
      return .network
    case .passkeyDeleted:
      return .passkeyDeleted
    case .rateLimited:
      return .rateLimited
    case .nameRefused:
      return .nameRefused
    case .usernameTaken:
      return .usernameTaken
    case .validation:
      return .validation
    case .accountDisabled, .appleCredentialMismatch, .invalidAppStorePurchase, .invalidResponse,
      .reauthenticationRequired, .unauthorized:
      return fallback
    }
  }
}
