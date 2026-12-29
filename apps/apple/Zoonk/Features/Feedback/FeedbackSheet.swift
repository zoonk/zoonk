import SwiftUI

extension View {
  /// The feedback form, its store kept with the screen that opens it: unfolding iPhone Duo makes
  /// the sheet's content again, which would lose a half-written message or a send in flight.
  func feedbackSheet(
    isPresented: Binding<Bool>, context: FeedbackContext, isReport: Bool = false
  ) -> some View {
    modifier(
      FeedbackSheetPresenter(
        isPresented: isPresented, context: context, isReport: isReport, isHelp: false))
  }

  func reportProblemSheet(_ target: Binding<FeedbackContext?>) -> some View {
    modifier(
      FeedbackSheetPresenter(
        isPresented: Binding {
          target.wrappedValue != nil
        } set: { shown in
          if !shown { target.wrappedValue = nil }
        },
        context: target.wrappedValue, isReport: true, isHelp: false))
  }

  /// Settings' Help: the learner says whether it's a question, a problem or an idea, and finds
  /// where Zoonk posts.
  func helpSheet(isPresented: Binding<Bool>) -> some View {
    modifier(
      FeedbackSheetPresenter(
        isPresented: isPresented, context: FeedbackContext(screen: "support"), isReport: false,
        isHelp: true))
  }
}

private struct FeedbackSheetPresenter: ViewModifier {
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var learner
  @Binding var isPresented: Bool
  let context: FeedbackContext?
  let isReport: Bool
  let isHelp: Bool

  @State private var store: FeedbackFormStore?

  func body(content: Content) -> some View {
    content
      .onChange(of: isPresented, initial: true) { _, isShown in
        store =
          isShown
          ? FeedbackFormStore(
            api: FeedbackAPI.live(), context: context, session: session, learner: learner,
            asksTopic: isHelp)
          : nil
        if context?.reportType == .birthYear {
          store?.message = String(
            localized: "I gave the wrong birth year. Can you clear it?", table: "Feedback",
            comment: "A request for help, without the year itself.")
        }
      }
      .presentsSheet(item: $store, onDismiss: dismissed, content: form)
  }

  private func dismissed() {
    isPresented = false
  }

  private func form(_ store: FeedbackFormStore) -> some View {
    FeedbackForm(store: store, isReport: isReport)
      .zoonkSheet()
  }
}

struct FeedbackSheet: View {
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var learner

  let api: any FeedbackAPIClient
  var context: FeedbackContext?

  var body: some View {
    OwnedFeedbackForm(
      store: FeedbackFormStore(api: api, context: context, session: session, learner: learner))
  }
}

private struct OwnedFeedbackForm: View {
  @State var store: FeedbackFormStore

  var body: some View {
    FeedbackForm(store: store, isReport: false)
  }
}

extension FeedbackFormStore {
  /// Only a visitor or a guest, whose account has no real email, types an email to be answered at.
  convenience init(
    api: any FeedbackAPIClient, context: FeedbackContext?, session: SessionStore,
    learner: LearnerSummaryStore, asksTopic: Bool = false
  ) {
    self.init(
      api: api, context: context,
      defaultEmail: learner.summary.value?.identity.isAnonymous == true
        ? nil : session.account?.user.email,
      token: session.authenticatedSession?.bearerToken, asksTopic: asksTopic,
      initialMessage: context?.reportType == .saveFailure
        ? String(localized: "I couldn’t save my answers.", table: "Feedback") : "")
  }

  var asksForEmail: Bool {
    defaultEmail.isEmpty
  }
}

private struct FeedbackForm: View {
  @Environment(\.dismiss) private var dismiss
  @FocusState private var focusedField: FeedbackField?
  @Bindable var store: FeedbackFormStore
  let isReport: Bool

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
        Section {
          FollowZoonkRow()
        }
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
