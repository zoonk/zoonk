import SwiftUI

/// What somebody writes to Zoonk's team. Help asks what the message is first, and has the app's own
/// `helpRows` under it.
struct FeedbackForm<HelpRows: View>: View {
  @Environment(\.dismiss) private var dismiss
  @FocusState private var focusedField: FeedbackField?
  @Bindable var store: FeedbackFormStore
  var isReport = false
  @ViewBuilder let helpRows: HelpRows

  var body: some View {
    NavigationStack {
      Group {
        if store.state == .sent {
          confirmation
        } else {
          form
        }
      }
      .navigationTitle(
        store.topic != nil
          ? Text(
            "Help", tableName: "Feedback", comment: "[support] Title of the Help form in Settings")
          : isReport
            ? Text(
              "Report a problem", tableName: "Feedback")
            : Text(
              "Send feedback",
              tableName: "Feedback")
      )
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        if store.state == .sent {
          ToolbarItem(placement: .confirmationAction) {
            Button(action: dismiss.callAsFunction) {
              Text(
                "Done",
                tableName: "Feedback",
                comment: "[button] Dismisses the feedback success confirmation.")
            }
          }
        } else {
          ToolbarItem(placement: .cancellationAction) {
            Button(action: dismiss.callAsFunction) {
              Text(
                "Cancel",
                tableName: "Feedback",
                comment: "Dismisses the feedback form without sending it.")
            }
            .disabled(store.state == .submitting)
          }

          ToolbarItem(placement: .confirmationAction) {
            BusyButton(isBusy: store.state == .submitting, icon: .check, action: submit) {
              Text("Send message", tableName: "Feedback")
            }
            .disabled(!store.canSubmit && store.state != .submitting)
          }
        }
      }
    }
    .announcesStatus(store.state == .sent ? thanks : nil)
    .interactiveDismissDisabled(store.state == .submitting)
    .presentationDragIndicator(.visible)
  }

  private var form: some View {
    ZoonkList {
      if store.topic != nil {
        Section {
          VStack(alignment: .leading, spacing: 16) {
            Text("We answer by email.", tableName: "Feedback")
              .foregroundStyle(.mutedForeground)

            FeedbackTopics(topic: $store.topic)
          }
        }
      } else if !isReport {
        Section {
          Text(
            "Ask a question, report a problem or share an idea. We answer by email.",
            tableName: "Feedback"
          )
          .foregroundStyle(.mutedForeground)
        }
      }

      if store.asksForEmail {
        Section {
          FormField(
            title: emailLabel,
            isFocused: focusedField == .email
          ) {
            emailField
          }
        } footer: {
          if !store.isSaveReport {
            SectionFooter {
              Text(
                "We’ll use this email to contact you.",
                tableName: "Feedback",
                comment: "Explains why the feedback form asks for an email address.")
            }
          }
        }
      }

      Section {
        // What's attached reads with the message, right under it, as main's does.
        VStack(alignment: .leading, spacing: 8) {
          FormField(
            title: Text(
              "Message",
              tableName: "Feedback"),
            isFocused: focusedField == .message
          ) {
            MultilineTextField(
              text: $store.message, limit: 5000, lines: 5...10,
              prompt: store.topic?.prompt
                ?? Text(
                  "How can we help you?",
                  tableName: "Feedback"),
              label: Text(
                "Message",
                tableName: "Feedback")
            )
            .focused($focusedField, equals: .message)
          }

          if store.attachesScreen {
            Label {
              Text(
                "This screen is attached",
                tableName: "Feedback")
            } icon: {
              Image(systemName: "paperclip")
            }
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
          }
        }
      }

      if store.topic != nil {
        helpRows
      }

      if case .failed(let failure) = store.state {
        Section {
          FailureLine(
            message: failureMessage(failure), systemImage: "exclamationmark.triangle",
            reports: failure == .validation ? nil : .line
          )
          .accessibilityAddTraits(.isStaticText)
        }
      }
    }
    .disabled(store.state == .submitting)
    .onChange(of: store.topic) { _, _ in
      store.clearFailure()
    }
    .onChange(of: store.email) { _, _ in
      store.clearFailure()
    }
    .onChange(of: store.message) { _, _ in
      store.clearFailure()
    }
  }

  private var emailField: some View {
    LabeledTextField(
      text: $store.email,
      prompt: LabeledTextField.emailPrompt
    ) { emailLabel }
    .focused($focusedField, equals: .email)
    .textInputAutocapitalization(.never)
    .keyboardType(.emailAddress)
    .autocorrectionDisabled()
    .textContentType(.emailAddress)
    .submitLabel(.next)
    .onSubmit {
      focusedField = .message
    }
  }

  private var emailLabel: Text {
    store.isSaveReport
      ? Text(
        "Your email, if you’d like a reply", tableName: "Feedback")
      : Text(
        "Email address", tableName: "Feedback",
        comment: "Email field label in the feedback form.")
  }

  private var confirmation: some View {
    StateMessage {
      Label {
        Text(thanks)
      } icon: {
        Image(systemName: "checkmark.circle.fill")
          .foregroundStyle(.success)
          .accessibilityHidden(true)
      }
    }
  }

  private var thanks: String {
    String(
      localized: "Thanks! We got your message.", table: "Feedback")
  }

  private func submit() {
    focusedField = nil

    Task {
      await store.submit()
    }
  }

  private func failureMessage(_ failure: FeedbackFailure) -> LocalizedStringResource {
    switch failure {
    case .network, .unavailable:
      LocalizedStringResource(
        "We couldn’t send your message. Try again, or email us at hello@zoonk.com.",
        table: "Feedback")
    case .validation:
      LocalizedStringResource(
        "Check your email and message, then try again.",
        table: "Feedback",
        comment: "Feedback form error when the submitted fields are invalid.")
    }
  }
}

private enum FeedbackField: Hashable {
  case email
  case message
}

extension FeedbackFormStore {
  /// Only somebody whose account has no email of its own types one to be answered at.
  fileprivate var asksForEmail: Bool { defaultEmail.isEmpty }
}
