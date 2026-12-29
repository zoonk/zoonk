import StoreKit
import SwiftUI

private enum AccountDeletionPhase: Equatable {
  case ready
  case emailReauthentication
  case deleted
  case deletedWithManualAppleRevocation
}

private enum PendingAccountDeletion {
  case apple(AppleSignInCredentials)
  case direct
  case email
}

struct AccountDeletionView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(SessionStore.self) private var session
  @Environment(SettingsStore.self) private var settings
  @State private var code = EmailVerificationCode()
  @State private var hasSentCode = false
  @FocusState private var isCodeFocused: Bool
  @State private var isAppStoreSubscriptionManagementPresented = false
  @State private var isConfirmingDeletion = false
  @State private var isPerformingDeletion = false
  @State private var pendingDeletion: PendingAccountDeletion?
  @State private var phase = AccountDeletionPhase.ready
  @State private var request = VisitRequest<AccountFailure>()

  let email: String
  let hasAppleAccount: Bool
  let subscription: AccountSubscription?

  var body: some View {
    content
      .barTitleAfterHero(
        String(
          localized: "Delete account", table: "Account",
          comment: "Account deletion navigation title")
      )
      .confirmationDialog(
        Text(
          "Delete your account?",
          tableName: "Account"),
        isPresented: $isConfirmingDeletion,
        titleVisibility: .visible
      ) {
        Button(role: .destructive) {
          request.run { await performConfirmedDeletion() }
        } label: {
          Text(
            "Delete account",
            tableName: "Account",
            comment: "Confirms permanent account deletion")
        }

        Button(role: .cancel) {
          pendingDeletion = nil
        } label: {
          Text("Cancel", tableName: "Account", comment: "Cancels permanent account deletion")
        }
      } message: {
        Text(
          verbatim: [deletedForGood, webPlusNotice]
            .compactMap(\.self)
            .joined(separator: "\n\n"))
      }
      .loads(settings.webPlus, refreshable: false)
      .onVisitEnd { request.leave() }
      .onChange(of: session.account?.user.id) { _, accountId in
        dismissStaleDeletion(accountId: accountId)
      }
      .manageSubscriptionsSheet(isPresented: $isAppStoreSubscriptionManagementPresented)
  }

  @ViewBuilder
  private var content: some View {
    switch phase {
    case .ready:
      deletionForm
    case .emailReauthentication:
      emailReauthenticationForm
    case .deleted:
      deletedContent
    case .deletedWithManualAppleRevocation:
      manualAppleRevocationContent
    }
  }

  private var deletionForm: some View {
    ZoonkList {
      deletedData
      deletionActionSection

      if let failure = request.outcome {
        Section {
          AccountFailureMessage(failure: failure, alignment: .leading)
        }
      }
    }
  }

  private var emailReauthenticationForm: some View {
    QuestionForm {
      deletedData
      emailReauthenticationSection
    } buttons: {
      AccountFailureMessage(failure: code.displayedFailure(request.outcome))
      emailReauthenticationButtons
    }
    .onChange(of: code.normalized) {
      if code.normalized.count == EmailVerificationCode.length {
        isCodeFocused = false
      }
    }
    .onChange(of: hasSentCode) {
      isCodeFocused = hasSentCode
    }
  }

  @ViewBuilder
  private var deletedData: some View {
    Section {
      PageHeader(
        LocalizedStringResource(
          "Delete your account?", table: "Account",
          comment: "Final confirmation title before permanent account deletion"),
        supporting: Text(verbatim: deletedForGood))
    }

    if let storeSubscriptionProvider {
      Section {
        subscriptionManagementControl(for: storeSubscriptionProvider)
      } footer: {
        SectionFooter {
          subscriptionDeletionMessage(for: storeSubscriptionProvider)
        }
      }
    }
  }

  @ViewBuilder
  private var deletionActionSection: some View {
    if hasAppleAccount {
      Section {
        HStack {
          Spacer()

          AppleAuthorizationButton(
            isDisabled: session.isWorking,
            requestsProfile: false,
            onCredentials: prepareAppleDeletion,
            onFailure: { _ in showEmailReauthentication() })

          Spacer()
        }

        Button {
          showEmailReauthentication()
        } label: {
          Text(
            "Use email instead",
            tableName: "Account",
            comment: "Uses email OTP when Apple deletion reauthorization is unavailable")
        }
        .disabled(session.isWorking)
      } footer: {
        SectionFooter {
          logInAgainReason
        }
      }
    } else {
      Section {
        BusyButton(isBusy: isPerformingDeletion, role: .destructive, isRow: true) {
          pendingDeletion = .direct
          isConfirmingDeletion = true
        } label: {
          Text(
            "Delete account",
            tableName: "Account",
            comment: "Starts permanent account deletion")
        }
        .foregroundStyle(.destructiveText)
        .disabled(session.isWorking && !isPerformingDeletion)
      }
    }
  }

  private var emailReauthenticationSection: some View {
    Section {
      LabeledContent {
        Text(email)
          .foregroundStyle(.mutedForeground)
      } label: {
        Text(
          "Email",
          tableName: "Account",
          comment: "Fixed account email used to reauthorize deletion")
      }

      if hasSentCode {
        FittedTextInput(text: $code.text, limit: EmailVerificationCode.length, digitsOnly: true) {
          text, selection in
          LabeledTextField(
            text: text, selection: selection,
            prompt: Text(
              "6-digit code",
              tableName: "Account",
              comment: "Placeholder for the account deletion verification code"
            )
          ) {
            Text(
              "Verification code",
              tableName: "Account",
              comment: "Account deletion verification code field label")
          }
          .keyboardType(.asciiCapableNumberPad)
          .textContentType(.oneTimeCode)
          .focused($isCodeFocused)
          .disabled(session.isWorking || code.needsNewCode)
        }
      }
    } footer: {
      SectionFooter {
        logInAgainReason
      }
    }
  }

  private var emailReauthenticationButtons: some View {
    Group {
      if hasSentCode {
        if !code.needsNewCode {
          BusyButton(isBusy: isPerformingDeletion, role: .destructive) {
            pendingDeletion = .email
            isConfirmingDeletion = true
          } label: {
            Text(
              "Verify and delete",
              tableName: "Account",
              comment: "Verifies the email code and permanently deletes the account")
          }
          .buttonStyle(.mainAction)
          .disabled((!code.canSubmit || session.isWorking) && !isPerformingDeletion)
        }

        BusyButton(isBusy: session.isWorking && !isPerformingDeletion) {
          request.run { await sendEmailCode() }
        } label: {
          Text(
            "Send a new code",
            tableName: "Account",
            comment: "Sends a replacement account deletion verification code")
        }
        .buttonStyle(code.needsNewCode ? ZoonkButtonStyle.mainAction : .ghost)
        .disabled(isPerformingDeletion)
      } else {
        BusyButton(isBusy: session.isWorking) {
          request.run { await sendEmailCode() }
        } label: {
          Text(
            "Send verification code",
            tableName: "Account",
            comment: "Sends an email code for account deletion reauthorization")
        }
        .buttonStyle(.mainAction)
      }
    }
    .buttonSizing(.flexible)
    .controlSize(.large)
  }

  private var deletedContent: some View {
    StateMessage {
      Label {
        accountDeleted
      } icon: {
        Image(systemName: "checkmark.circle")
      }
    }
    .bottomBar {
      Button(action: dismiss.callAsFunction) {
        Text("Done", tableName: "Account", comment: "[button] Closes successful account deletion")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private var manualAppleRevocationContent: some View {
    StateMessage {
      Label {
        accountDeleted
      } icon: {
        Image(systemName: "checkmark.circle")
      }
    } description: {
      Text(
        "To finish, remove Zoonk from Sign in with Apple.",
        tableName: "Account",
        comment:
          "Explains that Zoonk deletion succeeded but Apple authorization needs manual removal")
    }
    .bottomBar {
      Button(action: dismiss.callAsFunction) {
        Text(
          "Done",
          tableName: "Account",
          comment: "[button] Closes the Apple revocation outcome")
      }
      .quietAction()

      Link(destination: AccountLinks.appleAccountAuthorizations) {
        Text(
          "Manage Sign in with Apple",
          tableName: "Account",
          comment: "Opens Apple account authorization management after deletion")
      }
      .buttonStyle(.mainAction)
    }
  }

  private var deletedForGood: String {
    String(
      localized:
        "Your goals, plans, progress, memory and uploads are deleted for good. This can’t be undone.",
      table: "Account")
  }

  private var logInAgainReason: Text {
    Text(
      "For your security, log in again, then delete your account.", tableName: "Account")
  }

  private var accountDeleted: Text {
    Text(
      "Your account was deleted.", tableName: "Account")
  }

  private var storeSubscriptionProvider: StoreSubscriptionProvider? {
    subscription.flatMap { StoreSubscriptionProvider(rawValue: $0.provider) }
  }

  /// Main's `DeletionPlusNotice`. A read that failed says nothing and never stops the deletion.
  private var webPlusNotice: String? {
    settings.webPlus.value == nil
      ? nil
      : String(
        localized: "Deleting your account ends Plus right away.", table: "Account",
        comment:
          "Shown only to subscribers, in the box that deletes their account.")
  }

  private var normalizedEmail: String {
    email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
  }

  /// Never hides the result of the deletion running on this device.
  private func dismissStaleDeletion(accountId: String?) {
    guard accountId == nil, !session.isWorking, !isPerformingDeletion else {
      return
    }

    guard phase == .ready || phase == .emailReauthentication else {
      return
    }

    dismiss()
  }

  @ViewBuilder
  private func subscriptionManagementControl(for provider: StoreSubscriptionProvider) -> some View {
    switch provider {
    case .apple:
      Button {
        isAppStoreSubscriptionManagementPresented = true
      } label: {
        Label {
          Text(
            "Manage App Store subscription",
            tableName: "Account",
            comment: "Opens Apple's subscription management before account deletion")
        } icon: {
          Image(systemName: "gearshape")
        }
      }
    case .google:
      Label {
        Text(
          "Managed on Google Play",
          tableName: "Account",
          comment: "Identifies Google Play as the owner of subscription billing")
      } icon: {
        Image(systemName: "info.circle")
      }
    }
  }

  private func subscriptionDeletionMessage(for provider: StoreSubscriptionProvider) -> Text {
    switch provider {
    case .apple:
      Text(
        "Deleting your account doesn’t cancel Plus from the App Store. Cancel it there.",
        tableName: "Account",
        comment:
          "Shown only to subscribers, in the box that deletes their account.")
    case .google:
      Text(
        "Deleting your account doesn’t cancel Plus from Google Play. Cancel it there.",
        tableName: "Account",
        comment:
          "Shown only to subscribers, in the box that deletes their account.")
    }
  }

  private func prepareAppleDeletion(_ credentials: AppleSignInCredentials) {
    pendingDeletion = .apple(credentials)
    isConfirmingDeletion = true
  }

  private func showEmailReauthentication() {
    request.outcome = nil
    pendingDeletion = nil
    phase = .emailReauthentication
  }

  private func performConfirmedDeletion() async -> AccountFailure? {
    guard let pendingDeletion, !isPerformingDeletion else {
      return nil
    }

    isPerformingDeletion = true
    defer {
      isPerformingDeletion = false
      self.pendingDeletion = nil
    }

    let result: AccountDeletionResult

    switch pendingDeletion {
    case .apple(let credentials):
      result = await session.deleteAccount(reauthorizedWith: credentials)
    case .direct:
      result = await session.deleteAccount()
    case .email:
      guard code.canSubmit, !session.isWorking else {
        return nil
      }

      let submittedCode = code.normalized
      result = await session.deleteAccount(
        reauthorizedEmail: normalizedEmail,
        code: submittedCode)

      if case .failed(let failure) = result {
        code.recordFailure(failure, for: submittedCode)
      }
    }

    return apply(result)
  }

  private func sendEmailCode() async -> AccountFailure? {
    guard
      session.account?.user.email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        == normalizedEmail
    else { return nil }

    switch await session.sendAccountDeletionEmailCode() {
    case .sent:
      code = EmailVerificationCode()
      hasSentCode = true
      isCodeFocused = true
    case .dropped:
      break
    case .failed(let failure):
      return failure
    }

    return nil
  }

  private func apply(_ result: AccountDeletionResult) -> AccountFailure? {
    switch result {
    case .deleted:
      phase = .deleted
    case .deletedWithManualAppleRevocation:
      phase = .deletedWithManualAppleRevocation
    case .emailReauthenticationRequired:
      phase = .emailReauthentication
    case .dropped:
      break
    case .failed(let failure):
      return failure
    case .signedOut:
      dismiss()
    }

    return nil
  }
}
