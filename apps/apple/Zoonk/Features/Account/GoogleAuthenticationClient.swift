import Foundation
import GoogleSignIn
import UIKit

extension SessionStore {
  func signInWithGoogle(from viewController: UIViewController) async -> AccountFailure? {
    await signInWithGoogle { [googleAuthentication] in
      guard let client = googleAuthentication as? GoogleAuthenticationClient else {
        throw GoogleAuthenticationError.unavailable
      }
      return try await client.signIn(from: viewController)
    }
  }
}

@MainActor
struct GoogleAuthenticationClient: GoogleAuthenticating {
  func signIn(from viewController: UIViewController) async throws -> String {
    do {
      guard isAvailable else {
        throw GoogleAuthenticationError.unavailable
      }

      let result = try await providerSignInResult(from: viewController)

      guard let identityToken = result.user.idToken?.tokenString else {
        throw GoogleAuthenticationError.invalidToken
      }

      return identityToken
    } catch {
      let providerError = error as NSError
      if providerError.domain == kGIDSignInErrorDomain,
        providerError.code == GIDSignInError.Code.canceled.rawValue
      {
        throw GoogleAuthenticationError.canceled
      }

      // The SDK gives almost every failure one code, and its message can name the account.
      // AppAuth's words for a page it didn't open never do, so only that failure is told apart.
      let pageDidNotOpen = error.localizedDescription == "Unable to open Safari."
      if pageDidNotOpen, UIAccessibility.isGuidedAccessEnabled {
        throw GoogleAuthenticationError.guidedAccess
      }

      FailedRequests.shared.heard(
        .google, error, reason: pageDidNotOpen ? "page didn't open" : nil)
      throw error
    }
  }

  func signOut() {
    GIDSignIn.sharedInstance.signOut()
  }

  func handle(_ url: URL) {
    _ = GIDSignIn.sharedInstance.handle(url)
  }

  /// The SDK raises an Objective-C exception without the public OAuth build settings.
  var isAvailable: Bool {
    guard
      let clientID = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
      !clientID.isEmpty,
      let serverClientID = Bundle.main.object(forInfoDictionaryKey: "GIDServerClientID")
        as? String,
      !serverClientID.isEmpty
    else {
      return false
    }

    return hasCallbackScheme(for: clientID)
  }

  /// The SDK flow crashes when the reversed client ID isn't a registered URL scheme.
  private func hasCallbackScheme(for clientID: String) -> Bool {
    guard
      let urlTypes = Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes")
        as? [[String: Any]]
    else {
      return false
    }

    let callbackScheme = clientID.split(separator: ".").reversed().joined(separator: ".")
    let registeredSchemes = urlTypes.flatMap {
      $0["CFBundleURLSchemes"] as? [String] ?? []
    }
    return registeredSchemes.contains(callbackScheme)
  }

  private func providerSignInResult(from viewController: UIViewController) async throws
    -> GIDSignInResult
  {
    guard let rootViewController = viewController.viewIfLoaded?.window?.rootViewController else {
      throw GoogleAuthenticationError.unavailable
    }

    return try await GIDSignIn.sharedInstance.signIn(
      withPresenting: rootViewController.topPresentedViewController)
  }
}

extension UIViewController {
  fileprivate var topPresentedViewController: UIViewController {
    presentedViewController?.topPresentedViewController ?? self
  }
}
