import SwiftUI

struct EmailLoginView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(SessionStore.self) private var session
  @State private var codeEntry: EmailCodeEntry?
  @State private var email = LoginEmail()
  @State private var request = VisitRequest<AccountFailure>()
  @FocusState private var isEmailFocused: Bool

  var body: some View {
    ZoonkList {
      Section {
        if let codeEntry {
          EmailCodeForm(entry: codeEntry, submitLabel: continueLabel) {
            Button(action: changeEmail) {
              Text(
                "Change email", tableName: "Account",
                comment: "Button that returns to the email entry step"
              )
            }
          }
          .id(codeEntry.id)
        } else {
          emailForm
        }
      }
    }
    .readableColumn(480)
    .navigationTitle(
      Text("Log in", tableName: "Account", comment: "Email login navigation title")
    )
    .toolbarTitleDisplayMode(.inline)
    .onChange(of: isEmailFocused) { wasFocused, _ in
      if wasFocused {
        email.leave()
      }
    }
    .onVisitEnd {
      request.leave()
      codeEntry?.leave()
    }
    .onChange(of: session.state) { _, state in
      dismissAfterSignIn(state)
    }
  }

  @ViewBuilder
  private var emailForm: some View {
    FormField(
      title: Text("Email", tableName: "Account", comment: "Email sign-in field label"),
      isFocused: isEmailFocused,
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
      .focused($isEmailFocused)
      .onSubmit(sendEmailCode)
      .accessibilityHint(
        failure.map { Text(AccountFailureMessage.message(for: $0)) } ?? Text(verbatim: "")
      )
      .disabled(session.isWorking)
    }
    .listRowSeparator(.hidden)

    VStack(spacing: 8) {
      BusyButton(isBusy: session.isWorking, action: sendEmailCode) {
        continueLabel
      }
      // main-action-in-page -- Sign-in's steps keep Continue under their field.
      .buttonStyle(.mainAction)
      .disabled(!session.isWorking && email.normalized.isEmpty)
      .keyboardShortcut(.defaultAction)

      AccountFormStatus(failure: failure)
    }
    .accountFormActions()
  }

  private var continueLabel: Text {
    Text("Continue", tableName: "Account")
  }

  private var failure: AccountFailure? {
    email.failure ?? request.outcome
  }

  private func changeEmail() {
    codeEntry?.leave()
    codeEntry = nil
    isEmailFocused = true
  }

  private func sendEmailCode() {
    guard !session.isWorking, !email.normalized.isEmpty, email.submit() else {
      return
    }

    let address = email.normalized
    request.run { [session] in
      await session.sendEmailCode(email: address)
    } then: { [session] failure in
      if failure == nil {
        codeEntry = EmailCodeEntry(email: address) {
          await session.sendEmailCode(email: address)
        } verify: { code in
          await session.signInWithEmailCode(email: address, code: code)
        }
      }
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
