import Foundation

extension SessionStore {
  static func preview(account: CurrentAccount? = nil) -> SessionStore {
    let clients = APIClientFactory.live(baseURL: AppConfiguration.current.apiBaseURL)
    let api = AccountAPI(clients: clients)
    return SessionStore.restored(
      account: account,
      api: api,
      googleAuthentication: GoogleAuthenticationClient())
  }
}

struct AccountAPI {
  private let clients: APIClientFactory

  init(clients: APIClientFactory) {
    self.clients = clients
  }

  func getCurrentAccount(token: String) async throws -> CurrentAccount {
    let output = try await perform(token: token) { client in
      try await client.getCurrentUser(.init())
    }

    switch output {
    case .ok(let response):
      return makeCurrentAccount(try response.body.json)
    case .unauthorized:
      throw AccountAPIError.unauthorized
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func sendEmailCode(email: String) async throws {
    let output = try await perform { client in
      try await client.createEmailSignInCode(.init(body: .json(.init(email: email))))
    }

    switch output {
    case .noContent:
      return
    case .badRequest(let response):
      let error = getAPIError(statusCode: 400, payload: try response.body.json)
      throw error == .validation ? AccountAPIError.invalidEmail : error
    case .forbidden(let response):
      throw getAPIError(statusCode: 403, payload: try response.body.json)
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func signInWithEmailCode(email: String, code: String, guestToken: String?) async throws -> String
  {
    let output = try await perform(token: guestToken) { client in
      try await client.createEmailCodeSession(.init(body: .json(.init(code: code, email: email))))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.token
    case .badRequest(let response):
      throw getAPIError(statusCode: 400, payload: try response.body.json)
    case .forbidden(let response):
      throw getAPIError(statusCode: 403, payload: try response.body.json)
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func signInAsGuest() async throws -> String {
    let output = try await perform { client in
      try await client.createGuestSession(.init())
    }

    switch output {
    case .created(let response):
      return try response.body.json.token
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .conflict, .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func signInWithApple(_ credentials: AppleSignInCredentials, guestToken: String?) async throws
    -> String
  {
    let output = try await perform(token: guestToken) { client in
      try await client.createAppleSession(
        .init(body: .json(makeAppleRequestBody(credentials))))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.token
    case .badRequest(let response):
      throw getAPIError(statusCode: 400, payload: try response.body.json)
    case .unauthorized:
      FailedRequests.shared.heard(FailedRequest(operation: "createAppleSession", status: 401))
      throw AccountAPIError.unauthorized
    case .forbidden(let response):
      throw getAPIError(statusCode: 403, payload: try response.body.json)
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func signInWithGoogle(idToken: String, guestToken: String?) async throws -> String {
    let output = try await perform(token: guestToken) { client in
      try await client.createGoogleSession(
        .init(body: .json(.init(idToken: idToken))))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.token
    case .badRequest(let response):
      throw getAPIError(statusCode: 400, payload: try response.body.json)
    case .unauthorized:
      FailedRequests.shared.heard(FailedRequest(operation: "createGoogleSession", status: 401))
      throw AccountAPIError.unauthorized
    case .forbidden(let response):
      throw getAPIError(statusCode: 403, payload: try response.body.json)
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func startPasskeySignIn() async throws -> PasskeyAttempt {
    let output = try await perform { client in
      try await client.createPasskeySignInAttempt(.init())
    }

    switch output {
    case .created(let response):
      return PasskeyAttempt(try response.body.json)
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func signInWithPasskey(_ responseJson: String, attemptToken: String, guestToken: String?)
    async throws -> String
  {
    let output = try await perform(token: guestToken) { client in
      try await client.createPasskeySession(
        .init(body: .json(.init(attemptToken: attemptToken, responseJson: responseJson))))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.token
    case .unauthorized:
      throw AccountAPIError.passkeyDeleted
    case .forbidden(let response):
      throw getAPIError(statusCode: 403, payload: try response.body.json)
    case .tooManyRequests:
      throw AccountAPIError.rateLimited
    case .badRequest, .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func updateProfile(token: String, name: String?, username: String?) async throws
    -> CurrentAccount
  {
    let output = try await perform(token: token) { client in
      try await client.updateCurrentUser(
        .init(body: .json(.init(name: name, username: username))))
    }

    switch output {
    case .ok(let response):
      return makeCurrentAccount(try response.body.json)
    case .badRequest(let response):
      throw getAPIError(statusCode: 400, payload: try response.body.json)
    case .unauthorized:
      throw AccountAPIError.unauthorized
    case .forbidden(let response):
      throw getAPIError(statusCode: 403, payload: try response.body.json)
    case .conflict(let response):
      throw getAPIError(statusCode: 409, payload: try response.body.json)
    case .unprocessableContent:
      throw AccountAPIError.nameRefused
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func getUsernameSuggestion(token: String) async throws -> String? {
    let output = try await perform(token: token) { client in
      try await client.getCurrentUserUsernameSuggestion()
    }

    switch output {
    case .ok(let response):
      return try response.body.json.username
    case .unauthorized:
      throw AccountAPIError.unauthorized
    default:
      throw AccountAPIError.invalidResponse
    }
  }

  func isUsernameAvailable(_ username: String) async throws -> Bool {
    let output = try await perform { client in
      try await client.getUsernameAvailability(path: .init(username: username))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.isAvailable
    default:
      throw AccountAPIError.invalidResponse
    }
  }

  func synchronizeAppleSubscription(
    token: String,
    signedTransaction: String
  ) async throws -> AppleSubscriptionSynchronization {
    let output = try await perform(token: token) { client in
      try await client.createAppleSubscription(
        .init(body: .json(.init(signedTransaction: signedTransaction))))
    }

    switch output {
    case .ok(let response):
      let synchronization = try response.body.json
      return AppleSubscriptionSynchronization(
        account: makeCurrentAccount(synchronization.currentAccount),
        isActive: synchronization.isActive)
    case .badRequest(let response):
      throw getAppleSubscriptionError(try response.body.json)
    case .unauthorized:
      throw AccountAPIError.unauthorized
    case .conflict:
      throw AccountAPIError.accountMismatch
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func signOut(token: String) async throws {
    let output = try await perform(token: token) { client in
      try await client.deleteCurrentSession(.init())
    }

    switch output {
    case .noContent:
      return
    case .forbidden, .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  func deleteAccount(
    token: String,
    appleCredentials: AppleSignInCredentials? = nil,
    emailCredentials: EmailReauthenticationCredentials? = nil
  ) async throws -> AccountDeletionResponse {
    let body = try makeAccountDeletionBody(
      appleCredentials: appleCredentials,
      emailCredentials: emailCredentials)
    let output = try await perform(token: token) { client in
      try await client.deleteCurrentUser(.init(body: .json(body)))
    }

    switch output {
    case .ok(let response):
      return AccountDeletionResponse(
        appleAuthorizationRevoked: try response.body.json.appleAuthorizationRevoked)
    case .badRequest(let response):
      throw getAPIError(statusCode: 400, payload: try response.body.json)
    case .unauthorized:
      throw AccountAPIError.unauthorized
    case .forbidden(let response):
      throw getAPIError(
        statusCode: 403,
        payload: try response.body.json,
        forbiddenError: .reauthenticationRequired)
    case .internalServerError, .undocumented:
      throw AccountAPIError.invalidResponse
    }
  }

  private func perform<Output: Sendable>(
    token: String? = nil,
    operation: @Sendable (Client) async throws -> Output
  ) async throws -> Output {
    do {
      return try await clients.perform(token: token, operation: operation)
    } catch is CancellationError {
      throw CancellationError()
    } catch APIError.network {
      throw AccountAPIError.network
    } catch {
      throw AccountAPIError.invalidResponse
    }
  }

  private func getAPIError(
    statusCode: Int,
    payload: Components.Schemas._Error,
    forbiddenError: AccountAPIError? = nil
  ) -> AccountAPIError {
    let code = payload.error.code

    if code == "ACCOUNT_DISABLED" {
      return .accountDisabled
    }

    if code == "ACCOUNT_DELETION_APPLE_MISMATCH" {
      return .appleCredentialMismatch
    }

    if code == "ACCOUNT_DELETION_EMAIL_MISMATCH" {
      return .accountMismatch
    }

    switch code {
    case "ACCOUNT_DELETION_OTP_EXPIRED":
      return .expiredCode
    case "ACCOUNT_DELETION_OTP_LOCKED":
      return .lockedCode
    case "ACCOUNT_DELETION_INVALID_OTP":
      return .invalidCode
    default:
      break
    }

    switch EmailCodeRefusal(rawValue: code) {
    case .expired: return .expiredCode
    case .locked: return .lockedCode
    case .invalid: return .invalidCode
    case nil: break
    }

    if statusCode == 403, let forbiddenError {
      return forbiddenError
    }

    if code == "INVALID_EMAIL" {
      return .invalidEmail
    }

    if code == "DISPOSABLE_EMAIL_NOT_ALLOWED" {
      return .disposableEmail
    }

    if statusCode == 409 || code == "USERNAME_IS_ALREADY_TAKEN" {
      return .usernameTaken
    }

    if statusCode == 400 {
      return .validation
    }

    return .invalidResponse
  }

  private func getAppleSubscriptionError(
    _ payload: Components.Schemas._Error
  ) -> AccountAPIError {
    if ["APPLE_PRODUCT_UNSUPPORTED", "APPLE_TRANSACTION_INVALID"].contains(payload.error.code) {
      return .invalidAppStorePurchase
    }

    return getAPIError(statusCode: 400, payload: payload)
  }

  private func makeAppleRequestBody(_ credentials: AppleSignInCredentials)
    -> Components.Schemas.AppleSessionRequest
  {
    let user = credentials.email.map {
      Components.Schemas.AppleSessionRequest.UserPayload(
        email: $0,
        name: .init(
          firstName: credentials.firstName,
          lastName: credentials.lastName))
    }

    return Components.Schemas.AppleSessionRequest(
      authorizationCode: credentials.authorizationCode,
      idToken: credentials.identityToken,
      nonce: credentials.nonce,
      user: user)
  }

  private func makeAccountDeletionBody(
    appleCredentials: AppleSignInCredentials?,
    emailCredentials: EmailReauthenticationCredentials?
  ) throws -> Components.Schemas.MeDeletion {
    switch (appleCredentials, emailCredentials) {
    case (.none, .none):
      return .MeDeletionEmpty(.init())
    case (.some(let credentials), .none):
      return .MeDeletionAppleCredentials(.init(appleCredentials: makeAppleRequestBody(credentials)))
    case (.none, .some(let credentials)):
      return .MeDeletionEmailCredentials(
        .init(
          emailCredentials: .init(
            email: credentials.email,
            otp: credentials.otp)))
    case (.some, .some):
      throw AccountAPIError.validation
    }
  }

  private func makeCurrentAccount(_ response: Components.Schemas.MeResponse) -> CurrentAccount {
    let subscription = response.account.subscription?.value1

    return CurrentAccount(
      account: AccountAccess(
        deletion: AccountDeletionRequirements(
          hasAppleAccount: response.account.deletion.hasAppleAccount),
        subscription: subscription.map {
          AccountSubscription(
            plan: $0.plan,
            provider: $0.provider,
            status: $0.status,
            endsAt: $0.cancelAt ?? ($0.cancelAtPeriodEnd == true ? $0.periodEnd : nil),
            periodEnd: $0.periodEnd)
        }),
      user: AccountUser(
        email: response.user.email,
        id: response.user.id,
        image: response.user.image,
        name: response.user.name,
        username: response.user.username))
  }
}

extension AccountAPI: AccountAPIClient {}

/// Why the server refused an emailed code.
enum EmailCodeRefusal: String {
  case expired = "EMAIL_SIGN_IN_CODE_EXPIRED"
  case invalid = "EMAIL_SIGN_IN_CODE_INVALID"
  case locked = "EMAIL_SIGN_IN_CODE_LOCKED"
}

extension PasskeyAttempt {
  init(_ attempt: Components.Schemas.PasskeyAttempt) {
    self.init(attemptToken: attempt.attemptToken, requestJson: attempt.requestJson)
  }
}
