import SwiftUI

struct EmailLoginView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(SessionStore.self) private var session
  @State private var code = EmailVerificationCode()
  @State private var email = LoginEmail()
  @State private var hasSentCode = false
  @State private var isResending = false
  @State private var request = VisitRequest<AccountFailure>()
  @State private var didResend = false
  @FocusState private var focusedField: Field?

  private enum Field {
    case email
    case code
  }

  var body: some View {
    ZoonkList {
      Section {
        Group {
          if hasSentCode {
            FormField(
              title: Text("Code from the email", tableName: "Account"),
              isFocused: focusedField == .code,
              isInvalid: failure == .invalidCode || code.needsNewCode
            ) {
              FittedTextInput(
                text: $code.text, limit: EmailVerificationCode.length, digitsOnly: true
              ) {
                text, selection in
                LabeledTextField(
                  text: text, selection: selection,
                  prompt: Text(
                    "6-digit code",
                    tableName: "Account",
                    comment: "Placeholder for the email sign-in code"
                  )
                ) {
                  Text("Code from the email", tableName: "Account")
                }
                .keyboardType(.asciiCapableNumberPad)
                .textContentType(.oneTimeCode)
                .focused($focusedField, equals: .code)
                .onSubmit(signIn)
                .accessibilityHint(failureHint)
                .disabled(session.isWorking || code.needsNewCode)
              }
            } hint: {
              Text(
                "Enter the code we sent to \(normalizedEmail).", tableName: "Account",
                comment: "Under the code field; the argument is the learner's email address")
            }
          } else {
            FormField(
              title: Text("Email", tableName: "Account", comment: "Email sign-in field label"),
              isFocused: focusedField == .email,
              isInvalid: failure == .invalidEmail || failure == .disposableEmail
            ) {
              LabeledTextField(
                text: $email.text,
                prompt: LabeledTextField.emailPrompt
              ) {
                Text("Email", tableName: "Account", comment: "Email sign-in field label")
              }
              .textInputAutocapitalization(.never)
              .keyboardType(.emailAddress)
              .autocorrectionDisabled()
              .textContentType(.emailAddress)
              .submitLabel(.continue)
              .focused($focusedField, equals: .email)
              .onSubmit(sendEmailCode)
              .accessibilityHint(failureHint)
              .disabled(session.isWorking)
            }
          }
        }
        .listRowSeparator(.hidden)

        VStack(spacing: 8) {
          if code.needsNewCode {
            resendButton
              // main-action-in-page -- Sign-in's steps keep Continue under their field.
              .buttonStyle(.mainAction)
              .keyboardShortcut(.defaultAction)
          } else {
            BusyButton(
              isBusy: session.isWorking && !isResending,
              action: hasSentCode ? signIn : sendEmailCode
            ) {
              Text("Continue", tableName: "Account")
            }
            // main-action-in-page -- Sign-in's steps keep Continue under their field.
            .buttonStyle(.mainAction)
            .disabled(
              isResending
                || (!session.isWorking && (hasSentCode ? !code.canSubmit : normalizedEmail.isEmpty))
            )
            .keyboardShortcut(.defaultAction)
          }

          ZStack(alignment: .leading) {
            Text(verbatim: " ").typeStyle(.note).hidden()
            if let failure {
              AccountFailureMessage(failure: failure, alignment: .leading)
            } else if didResend {
              Text(resentMessage)
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .announcesStatus(didResend ? resentMessage : nil)

          if hasSentCode {
            ViewThatFits(in: .horizontal) {
              HStack(spacing: 0) { recoveryActions }.fixedSize(horizontal: true, vertical: false)
              VStack(spacing: 0) { recoveryActions }
            }
            .buttonSizing(.fitted)
          }
        }
        .controlSize(.large)
        .buttonSizing(.flexible)
        .layoutCellControl("button")
        .rowInsets(.top, 0)
        .listRowSeparator(.hidden)
      }
    }
    .readableColumn(480)
    .navigationTitle(
      Text("Log in", tableName: "Account", comment: "Email login navigation title")
    )
    .toolbarTitleDisplayMode(.inline)
    .onChange(of: focusedField) { previous, _ in
      if previous == .email {
        email.leave()
      }
    }
    .onVisitEnd { request.leave() }
    .onChange(of: session.state) { _, state in
      dismissAfterSignIn(state)
    }
    .onChange(of: code.normalized) {
      if code.normalized.count == EmailVerificationCode.length {
        focusedField = nil
        signIn()
      }
    }
  }

  private var failure: AccountFailure? {
    hasSentCode ? code.displayedFailure(request.outcome) : email.failure ?? request.outcome
  }

  private var failureHint: Text {
    failure.map { Text(AccountFailureMessage.message(for: $0)) } ?? Text(verbatim: "")
  }

  private var resentMessage: String {
    String(localized: "We emailed you again.", table: "Account")
  }

  private var resendButton: some View {
    BusyButton(isBusy: isResending, action: sendEmailCode) {
      if code.needsNewCode {
        Text("Send a new code", tableName: "Account")
      } else {
        Text("Send again", tableName: "Account")
      }
    }
    .disabled(session.isWorking && !isResending)
  }

  @ViewBuilder
  private var recoveryActions: some View {
    if !code.needsNewCode {
      resendButton.buttonStyle(.ghost)
    }
    Button {
      code = EmailVerificationCode()
      hasSentCode = false
      focusedField = .email
      didResend = false
      request.outcome = nil
    } label: {
      Text(
        "Change email", tableName: "Account", comment: "Button that returns to the email entry step"
      )
    }
    .buttonStyle(.ghost)
    .disabled(session.isWorking || isResending)
  }

  private var normalizedEmail: String {
    email.normalized
  }

  private func sendEmailCode() {
    guard !session.isWorking, !isResending, !normalizedEmail.isEmpty, email.submit() else {
      return
    }

    didResend = false
    isResending = hasSentCode
    let address = normalizedEmail
    request.run {
      defer { isResending = false }
      return await session.sendEmailCode(email: address)
    } then: { failure in
      if failure == nil {
        didResend = hasSentCode
        code = EmailVerificationCode()
        hasSentCode = true
        focusedField = .code
      }
    }
  }

  private func signIn() {
    guard hasSentCode, code.canSubmit, !isResending, !session.isWorking else {
      return
    }

    didResend = false
    let submittedCode = code.normalized
    request.run {
      await session.signInWithEmailCode(email: normalizedEmail, code: submittedCode)
    } then: { failure in
      code.recordFailure(failure, for: submittedCode)
    }
  }

  private func dismissAfterSignIn(_ state: AccountSessionState) {
    guard case .signedIn = state else {
      return
    }

    dismiss()
  }
}

#Preview {
  NavigationStack {
    EmailLoginView()
  }
  .environment(SessionStore.preview())
}

/// The address the learner logs in with. A wrong one says so under its field once they leave it or
/// press Continue, as main's login says it on Continue, and from then on as they fix it.
struct LoginEmail {
  var text = ""
  private var isChecked = false

  var normalized: String {
    text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
  }

  var isValid: Bool {
    let parts = normalized.split(separator: "@", omittingEmptySubsequences: false)
    return parts.count == 2 && !parts[0].isEmpty && parts[1].contains(".")
  }

  var failure: AccountFailure? {
    isChecked && !isValid ? .invalidEmail : nil
  }

  /// Leaving an empty field says nothing.
  mutating func leave() {
    isChecked = isChecked || !normalized.isEmpty
  }

  /// Whether the address can be sent.
  mutating func submit() -> Bool {
    isChecked = true
    return isValid
  }
}
