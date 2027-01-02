import SwiftUI

struct LoginView: View {
  @Environment(SessionStore.self) private var session
  @State private var hasOfferedPasskey = false
  @State private var passkeyPrompt = PasskeyPrompt()
  @State private var signingIn = VisitRequest<AccountFailure>()

  var body: some View {
    ScrollView {
      VStack(spacing: 24) {
        AccountHero(title: title, symbol: "person.crop.circle.badge.checkmark")

        VStack(spacing: 12) {
          AppleAuthorizationButton(
            isDisabled: session.isWorking,
            requestsProfile: true,
            onCredentials: { credentials in
              signingIn.run { [session] in await session.signInWithApple(credentials) }
            },
            onStart: { signingIn.leave() },
            onFailure: {
              switch $0 {
              case .guidedAccess:
                signingIn.outcome = .guidedAccess
              case .noAppleAccount:
                signingIn.outcome = .appleAccountRequired
              case .failed(let error):
                FailedRequests.shared.heard(.apple, error)
                signingIn.outcome = .signIn
              }
            }
          )
          .lastUsedMark(session.lastLoginMethod == .apple)

          if session.isGoogleSignInAvailable {
            GoogleAuthorizationButton(isDisabled: session.isWorking) { viewController in
              signingIn.run { [session] in await session.signInWithGoogle(from: viewController) }
            }
            .lastUsedMark(session.lastLoginMethod == .google)
          }

          Button {
            signInWithPasskey()
          } label: {
            HStack(spacing: 12) {
              Image(systemName: "key")
                .accessibilityHidden(true)

              Text("Log in with passkey", tableName: "Account")
            }
          }
          .buttonStyle(AuthenticationButtonStyle())
          .lastUsedMark(session.lastLoginMethod == .passkey)

          NavigationLink {
            EmailLoginView()
          } label: {
            HStack(spacing: 12) {
              Image(systemName: "envelope")
                .accessibilityHidden(true)

              Text(
                "Continue with email",
                tableName: "Account",
                comment: "Email sign-in button label"
              )
            }
          }
          .buttonStyle(AuthenticationButtonStyle())
          .lastUsedMark(session.lastLoginMethod == .email)
        }
        .frame(maxWidth: authenticationButtonMaximumWidth)
        .disabled(session.isWorking)

        if session.isWorking {
          ProgressView()
            .controlSize(.small)
        }

        AccountFailureMessage(failure: signingIn.outcome)

        Text(
          "By continuing, you agree to our \(termsLink) and \(privacyLink).",
          tableName: "Account",
          comment:
            "Legal agreement below the sign-in methods; the arguments are the links to the terms of service and the privacy policy"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: authenticationButtonMaximumWidth, alignment: .leading)
      }
      .frame(maxWidth: 480)
      .listRowEdges()
      .padding(.vertical, 24)
      .frame(maxWidth: .infinity)
    }
    .barTitleAfterHero(title)
    .presents(from: passkeyPrompt.presenter)
    .onVisitEnd { signingIn.leave() }
    .onAppear {
      if !hasOfferedPasskey {
        hasOfferedPasskey = true
        signInWithPasskey(isOffer: true)
      }
    }
  }

  private func signInWithPasskey(isOffer: Bool = false) {
    signingIn.run { [session, passkeyPrompt] in
      await session.signInWithPasskey(passkeyPrompt, isOffer: isOffer)
    }
  }

  private var title: String {
    String(
      localized: "Log in or create an account", table: "Account",
      comment: "Title above the native sign-in methods; new learners create an account here too")
  }

  private var termsLink: AttributedString {
    linked(
      AttributedString(
        localized: "Terms of Service", table: "Account", comment: "Link to the terms of service"),
      to: AccountLinks.terms)
  }

  private var privacyLink: AttributedString {
    linked(
      AttributedString(
        localized: "Privacy Policy", table: "Account", comment: "Link to the privacy policy"),
      to: AccountLinks.privacy)
  }

  /// The tint is ink, so a link inside a sentence is told apart by its underline.
  private func linked(_ title: AttributedString, to url: URL) -> AttributedString {
    var link = title
    link.link = url
    link.underlineStyle = .softLink
    return link
  }
}

struct AccountFailureMessage: View {
  let failure: AccountFailure?
  var alignment: TextAlignment = .center

  @ViewBuilder
  var body: some View {
    if let failure {
      FailureLine(
        message: Self.message(for: failure), systemImage: "exclamationmark.circle",
        reports: failure.shown
      )
      .typeStyle(.note)
      .multilineTextAlignment(alignment)
      .accessibilityElement(children: .combine)
    }
  }

  static func message(for failure: AccountFailure) -> LocalizedStringResource {
    switch failure {
    case .appleAccountRequired:
      LocalizedStringResource(
        "Sign in to your Apple Account in Settings first.",
        table: "Account",
        comment:
          "Under the sign-in buttons after Sign in with Apple stopped because the device has no Apple Account"
      )
    case .emailCodeDelivery:
      LocalizedStringResource(
        "We couldn’t send a code. Try again.",
        table: "Account")
    case .profileSave:
      LocalizedStringResource(
        "We couldn’t save your profile. Try again.", table: "Account",
        comment: "The learner's name or username wasn't saved")
    case .accountDeletion:
      LocalizedStringResource(
        "We couldn’t delete your account. Try again or email hello@zoonk.com.",
        table: "Account")
    case .accountMismatch:
      LocalizedStringResource(
        "That code is for another account. Send a new code.",
        table: "Account",
        comment: "Error shown when an account deletion code belongs to a different account")
    case .expiredCode:
      LocalizedStringResource("This code expired.", table: "Account")
    case .guidedAccess:
      LocalizedStringResource(
        "Turn off Guided Access and try again.",
        table: "Account",
        comment:
          "Under a button that logs in with Apple, Google or a passkey, or adds a passkey, when it can’t open because Guided Access, the iOS setting that keeps one app open, is on. Use Apple’s own name for it (Turkish: Denetimli Erişim)"
      )
    case .lockedCode:
      LocalizedStringResource("Too many wrong tries.", table: "Account")
    case .invalidCode:
      LocalizedStringResource(
        "That code isn’t right. Try again.",
        table: "Account",
        comment: "Error shown when an email verification code is incorrect")
    case .invalidEmail:
      LocalizedStringResource(
        "Enter a valid email address.",
        table: "Account",
        comment: "Error shown when an email address is invalid")
    case .disposableEmail:
      LocalizedStringResource(
        "Temporary email addresses don’t work here. Use another email.",
        table: "Account",
        comment: "Temporary inbox rejection; persistent privacy aliases remain supported")
    case .network:
      LocalizedStringResource(
        "Check your connection and try again.",
        table: "Account")
    case .passkeyAlreadyAdded:
      LocalizedStringResource(
        "This device already has a passkey for your account.",
        table: "Account")
    case .passkeyChange:
      LocalizedStringResource(
        "That didn’t work. Try again in a moment.",
        table: "Account",
        comment: "A passkey couldn't be added or deleted")
    case .passkeyDeleted:
      LocalizedStringResource(
        "That passkey was deleted. Log in another way.",
        table: "Account")
    case .passkeyUnavailable:
      LocalizedStringResource(
        "This device can’t use passkeys right now. Log in another way.",
        table: "Account")
    case .passkeyUnconfirmed:
      LocalizedStringResource(
        "That wasn’t confirmed with one of your passkeys. Try again.",
        table: "Account")
    case .rateLimited:
      LocalizedStringResource(
        "Too many tries. Try again in a minute.",
        table: "Account",
        comment: "Error shown when sign-in attempts are temporarily rate limited")
    case .nameRefused:
      LocalizedStringResource(
        "Your page is public. Choose another name for it.", table: "Account",
        comment: "This name can’t appear on a public page.")
    case .usernameTaken:
      LocalizedStringResource(
        "That username is already taken.",
        table: "Account",
        comment: "Error shown when a chosen username is unavailable")
    case .validation:
      LocalizedStringResource(
        "Check the information and try again.",
        table: "Account",
        comment: "Error shown when profile information is invalid")
    case .signIn:
      LocalizedStringResource(
        "We couldn’t log you in. Try again or email hello@zoonk.com.",
        table: "Account",
        comment: "Generic sign-in failure message")
    case .signOut:
      LocalizedStringResource(
        "We couldn’t log you out. Check your connection and try again.",
        table: "Account",
        comment: "Under the settings after logging out failed")
    }
  }
}

#Preview {
  NavigationStack {
    LoginView()
  }
  .environment(SessionStore.preview())
}
