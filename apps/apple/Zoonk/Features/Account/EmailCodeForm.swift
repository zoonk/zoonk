import SwiftUI

/// The field for a code we emailed.
struct EmailCodeField: View {
  @Binding var code: EmailVerificationCode
  let email: String
  let failure: AccountFailure?
  let isLocked: Bool
  @FocusState.Binding var isFocused: Bool
  var onSubmit: () -> Void = {}

  var body: some View {
    FormField(
      title: title, isFocused: isFocused,
      isInvalid: failure == .invalidCode || code.needsNewCode
    ) {
      FittedTextInput(text: $code.text, limit: EmailVerificationCode.length, digitsOnly: true) {
        text, selection in
        LabeledTextField(
          text: text, selection: selection,
          prompt: Text(
            "6-digit code",
            tableName: "Account",
            comment: "Placeholder for the code we emailed"
          )
        ) {
          title
        }
        .keyboardType(.asciiCapableNumberPad)
        .textContentType(.oneTimeCode)
        .focused($isFocused)
        .onSubmit(onSubmit)
        .accessibilityHint(
          failure.map { Text(AccountFailureMessage.message(for: $0)) } ?? Text(verbatim: "")
        )
        .disabled(isLocked || code.needsNewCode)
      }
    } hint: {
      Text(
        "Enter the code we sent to \(email).", tableName: "Account",
        comment: "Under the code field; the argument is the learner's email address")
    }
    .onChange(of: code.normalized) {
      if code.normalized.count == EmailVerificationCode.length {
        isFocused = false
        onSubmit()
      }
    }
  }

  private var title: Text {
    Text("Code from the email", tableName: "Account")
  }
}

/// A list's rows for the code already on its way: its field, the button that checks it and another
/// code, with a page's own `recovery` beside that.
struct EmailCodeForm<Recovery: View>: View {
  let entry: EmailCodeEntry
  let submitLabel: Text
  @ViewBuilder let recovery: Recovery

  @FocusState private var isFocused: Bool

  var body: some View {
    @Bindable var entry = entry

    EmailCodeField(
      code: $entry.code, email: entry.email, failure: entry.failure,
      isLocked: entry.isVerifying || entry.isResending, isFocused: $isFocused,
      onSubmit: entry.submit
    )
    .listRowSeparator(.hidden)
    .onAppear { isFocused = true }
    .onChange(of: entry.didResend) {
      if entry.didResend { isFocused = true }
    }

    VStack(spacing: 8) {
      if entry.code.needsNewCode {
        resendButton
          // main-action-in-page -- Sign-in's steps keep Continue under their field.
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
      } else {
        BusyButton(isBusy: entry.isVerifying, action: entry.submit) {
          submitLabel
        }
        // main-action-in-page -- Sign-in's steps keep Continue under their field.
        .buttonStyle(.mainAction)
        .disabled(entry.isResending || (!entry.isVerifying && !entry.code.canSubmit))
        .keyboardShortcut(.defaultAction)
      }

      AccountFormStatus(failure: entry.failure, note: entry.didResend ? resentMessage : nil)

      ViewThatFits(in: .horizontal) {
        HStack(spacing: 0) { recoveryActions }.fixedSize(horizontal: true, vertical: false)
        VStack(spacing: 0) { recoveryActions }
      }
      .buttonSizing(.fitted)
    }
    .accountFormActions()
  }

  @ViewBuilder
  private var recoveryActions: some View {
    if !entry.code.needsNewCode {
      resendButton
        .buttonStyle(.ghost)
    }

    recovery
      .buttonStyle(.ghost)
      .disabled(entry.isVerifying || entry.isResending)
  }

  private var resendButton: some View {
    BusyButton(isBusy: entry.isResending, action: entry.resend) {
      if entry.code.needsNewCode {
        Text("Send a new code", tableName: "Account")
      } else {
        Text("Send again", tableName: "Account")
      }
    }
    .disabled(entry.isVerifying)
  }

  private var resentMessage: String {
    String(localized: "We emailed you again.", table: "Account")
  }
}

/// How a form's request went, under its button, in room it keeps while there's nothing to say.
struct AccountFormStatus: View {
  let failure: AccountFailure?
  var note: String?

  var body: some View {
    ZStack(alignment: .leading) {
      Text(verbatim: " ").typeStyle(.note).hidden()

      if let failure {
        AccountFailureMessage(failure: failure, alignment: .leading)
      } else if let note {
        Text(note)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .announcesStatus(note)
  }
}

extension View {
  /// A form's buttons, in the list's row right under its fields.
  func accountFormActions() -> some View {
    controlSize(.large)
      .buttonSizing(.flexible)
      .layoutCellControl("button")
      .rowInsets(.top, 0)
      .listRowSeparator(.hidden)
  }
}
