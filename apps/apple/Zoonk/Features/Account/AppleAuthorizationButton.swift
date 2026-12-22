import AuthenticationServices
import SwiftUI

struct AppleAuthorizationButton: View {
  @Environment(\.colorScheme) private var colorScheme
  @State private var nonce: String?

  let isDisabled: Bool
  let requestsProfile: Bool
  let onCredentials: (AppleSignInCredentials) -> Void
  let onFailure: (AccountFailure) -> Void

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
    do {
      let nonce = try AuthenticationNonce.make()
      self.nonce = nonce
      request.nonce = AuthenticationNonce.hash(nonce)
      request.requestedScopes = requestsProfile ? [.email, .fullName] : []
    } catch {
      nonce = nil
      fail(error)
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
        fail(AppleCredentialError.incomplete)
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
      // What Apple answers once a learner closes its "Sign in to your Apple Account" prompt, or
      // opens Settings from it.
      case .unknown:
        onFailure(.appleAccountRequired)
      default:
        fail(error)
      }
    }
  }

  private func fail(_ error: any Error) {
    FailedRequests.shared.heard(.apple, error)
    onFailure(.signIn)
  }
}

private enum AppleCredentialError: Error {
  case incomplete
}
