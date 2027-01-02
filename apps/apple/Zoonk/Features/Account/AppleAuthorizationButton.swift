import AuthenticationServices
import SwiftUI

struct AppleAuthorizationButton: View {
  @Environment(\.colorScheme) private var colorScheme
  @State private var nonce: String?

  let isDisabled: Bool
  let requestsProfile: Bool
  let onCredentials: (AppleSignInCredentials) -> Void
  var onStart: () -> Void = {}
  let onFailure: (AppleAuthorizationFailure) -> Void

  var body: some View {
    SignInWithAppleButton(
      .continue,
      onRequest: prepareRequest,
      onCompletion: handleCompletion
    )
    .signInWithAppleButtonStyle(colorScheme == .dark ? .black : .white)
    .id(colorScheme)
    .authenticationButtonFrame()
    .disabled(isDisabled)
  }

  /// Apple supplies personal details at most once, so only the initial sign-in asks for them.
  private func prepareRequest(_ request: ASAuthorizationAppleIDRequest) {
    onStart()

    do {
      let nonce = try AuthenticationNonce.make()
      self.nonce = nonce
      request.nonce = AuthenticationNonce.hash(nonce)
      request.requestedScopes = requestsProfile ? [.email, .fullName] : []
    } catch {
      nonce = nil
      onFailure(.failed(error))
    }
  }

  private func handleCompletion(_ result: Result<ASAuthorization, any Error>) {
    switch result {
    case .success(let authorization):
      guard
        let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
        let authorizationCodeData = credential.authorizationCode,
        let authorizationCode = String(data: authorizationCodeData, encoding: .utf8),
        let tokenData = credential.identityToken,
        let identityToken = String(data: tokenData, encoding: .utf8),
        let nonce
      else {
        onFailure(.failed(AppleCredentialError.incomplete))
        return
      }

      onCredentials(
        AppleSignInCredentials(
          authorizationCode: authorizationCode,
          email: credential.email,
          firstName: credential.fullName?.givenName,
          identityToken: identityToken,
          lastName: credential.fullName?.familyName,
          nonce: nonce))

    case .failure(let error):
      switch (error as? ASAuthorizationError)?.code {
      case .canceled:
        return
      case .unknown:
        onFailure(UIAccessibility.isGuidedAccessEnabled ? .guidedAccess : .noAppleAccount)
      default:
        onFailure(.failed(error))
      }
    }
  }
}

enum AppleAuthorizationFailure {
  /// Apple's sheet doesn't open in Guided Access, and the error is the one for no Apple Account.
  case guidedAccess
  /// What Apple answers once a learner closes its "Sign in to your Apple Account" prompt, or opens
  /// Settings from it.
  case noAppleAccount
  case failed(any Error)
}

private enum AppleCredentialError: Error {
  case incomplete
}
