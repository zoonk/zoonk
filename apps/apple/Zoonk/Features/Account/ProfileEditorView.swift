import SwiftUI

struct ProfileEditorView: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.isPaneSplit) private var isBesideTheList
  @Environment(SessionStore.self) private var session
  @State private var name: String
  @State private var username: String
  @State private var usernameCheck: UsernameCheck?
  /// Setup shows the username only when no username could be suggested.
  @State private var asksUsername = false
  @State private var isSaved = false
  /// The save's failure, said while the learner is on the page.
  @State private var saving = VisitRequest<ProfileSave>()
  @State private var passkeys = PasskeysVisit()
  @FocusState private var focusedField: Field?

  private enum Field {
    case name
    case username
  }

  let account: CurrentAccount
  let isRequiredSetup: Bool
  /// Decides what follows setup, while its name saves.
  private let decideNext: @MainActor () async -> Void

  init(
    account: CurrentAccount, isRequiredSetup: Bool,
    decideNext: @escaping @MainActor () async -> Void = {}
  ) {
    self.account = account
    self.isRequiredSetup = isRequiredSetup
    self.decideNext = decideNext
    _name = State(initialValue: account.user.name)
    _username = State(initialValue: account.user.username ?? "")
  }

  private static var savedLine: String {
    String(
      localized: "Saved.", table: "Account",
      comment: "The profile saved and its editor stays open beside the settings")
  }

  var body: some View {
    ZoonkList {
      // Its sections lock while it saves, not the list, so the button that saves keeps its focus.
      Group {
        if isRequiredSetup {
          StepHeader(title: setupTitle, description: nil)
        } else {
          Section {
            PageHeader(
              LocalizedStringResource(
                "Profile", table: "Account", comment: "Profile editor navigation title"))
          }
        }

        if !isRequiredSetup {
          Section {
            CertificateNamePreview(name: name)
          }
        }

        Section {
          Group {
            FormField(
              title: Text(
                "Name", tableName: "Account",
                comment: "[profile-or-buddy-name] Profile name field label"),
              isFocused: focusedField == .name, isInvalid: isNameTooLong
            ) {
              LabeledTextField(
                text: $name,
                prompt: Text(
                  "Your name",
                  tableName: "Account",
                  comment:
                    "Shown on a certificate where the learner's name goes, until they add one to their profile."
                )
              ) {
                Text(
                  "Name", tableName: "Account",
                  comment: "[profile-or-buddy-name] Profile name field label")
              }
              .textContentType(.name)
              .focused($focusedField, equals: .name)
              .accessibilityHint(
                isNameTooLong
                  ? Text("Use 150 characters or fewer.", tableName: "Account") : Text(verbatim: ""))
            } hint: {
              if isNameTooLong && !isRequiredSetup {
                Text(
                  "Use 150 characters or fewer.", tableName: "Account"
                )
                .foregroundStyle(.destructiveText)
              }
            }

            // Setup asks only the name: the username it saves is the one suggested, changed in Profile.
            if !isRequiredSetup || asksUsername {
              FormField(
                title: Text(
                  "Username", tableName: "Account", comment: "Profile username field label"),
                isFocused: focusedField == .username,
                isInvalid: usernameStatus == .taken || usernameStatus == .invalid
              ) {
                HStack(spacing: 2) {
                  Text(verbatim: "@")
                    .foregroundStyle(.mutedForeground)
                    .accessibilityHidden(true)

                  FittedTextInput(text: $username, limit: UsernameStatus.maxLength) {
                    text, selection in
                    LabeledTextField(
                      text: text, selection: selection,
                      prompt: Text(
                        "username",
                        tableName: "Account",
                        comment: "Placeholder for the username field"
                      )
                    ) {
                      Text(
                        "Username", tableName: "Account", comment: "Profile username field label")
                    }
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .textContentType(.username)
                    .focused($focusedField, equals: .username)
                    .accessibilityHint(
                      usernameStatus == .taken
                        ? usernameHint.takenUsername : usernameHint.usernameRules,
                      isEnabled: isRequiredSetup
                        && (usernameStatus == .taken || usernameStatus == .invalid))
                  }
                }
              } hint: {
                if !isRequiredSetup { usernameHint }
                if !normalizedUsername.isEmpty, usernameStatus != .invalid, usernameStatus != .taken
                {
                  UsernameAddresses(name: normalizedUsername)
                }
              }
            }
          }
          .disabled(isSaving)
          .listRowSeparator(isRequiredSetup ? .hidden : .automatic)
          if isRequiredSetup {
            VStack(alignment: .leading, spacing: 8) {
              StepButtons(canContinue: isValid, onContinue: save)
                .environment(\.isSavingAnswer, isSaving)
              if isNameTooLong {
                FailureLine(
                  message: LocalizedStringResource(
                    "Use 150 characters or fewer.", table: "Account"),
                  reports: nil
                )
                .typeStyle(.note)
              } else if let failure = saving.outcome?.failure {
                AccountFailureMessage(failure: failure, alignment: .leading)
              } else if asksUsername {
                usernameHint
                  .typeStyle(.note)
                  .foregroundStyle(.mutedForeground)
              }
            }
            .controlSize(.large)
            .buttonSizing(.flexible)
            .layoutCellControl("button")
            .rowInsets(.top, 0)
            .listRowSeparator(.hidden)
          }
        }

        if isSaved {
          Section {
            Label {
              Text(Self.savedLine)
            } icon: {
              Image(systemName: "checkmark.circle")
            }
            .typeStyle(.note)
            .foregroundStyle(.successText)
          }
        }

        if !isRequiredSetup {
          PasskeysSection(visit: passkeys)
        }
      }
    }
    .bottomBar(note: failureNote) {
      if !isRequiredSetup {
        BusyButton(isBusy: saving.isRunning, action: save) {
          Text("Save", tableName: "Account", comment: "Button that saves profile changes")
        }
        .buttonStyle(.mainAction)
        .disabled(!saving.isRunning && (!isValid || !isChanged || session.isWorking))
        .keyboardShortcut(.defaultAction)
      }
    }
    .navigationTitle(
      isRequiredSetup
        ? setupTitle
        : Text("Profile", tableName: "Account", comment: "Profile editor navigation title")
    )
    .toolbarTitleDisplayMode(.inline)
    .toolbar(removing: isRequiredSetup ? .title : nil)
    .barTitleAfterHero(
      isRequiredSetup
        ? ""
        : String(localized: "Profile", table: "Account", comment: "Profile editor navigation title")
    )
    .task {
      if isRequiredSetup, username.isEmpty {
        await suggestUsername()
      }
    }
    .task(id: normalizedUsername) {
      if usernameStatus == .checking, let check = await session.checkAddress(normalizedUsername) {
        usernameCheck = check
      }
    }
    .task(id: saving.outcome) {
      // Taken since it was suggested: the next Continue saves another.
      if isRequiredSetup, !asksUsername, saving.outcome == .failed(.usernameTaken) {
        await suggestUsername()
      }
    }
    .passkeysVisit(passkeys, isShown: !isRequiredSetup)
    .onDisappear { saving.leave() }
    .onChange(of: name) { isSaved = false }
    .onChange(of: username) {
      isSaved = false
      if isRequiredSetup { saving.outcome = nil }
    }
    .announcesStatus(isSaved ? Self.savedLine : nil)
  }

  /// Over Save, where it shows whatever the page is scrolled to; setup says it under its buttons.
  private var failureNote: BarNote? {
    guard !isRequiredSetup, let failure = saving.outcome?.failure else { return nil }
    return BarNote(AccountFailureMessage.message(for: failure), reports: failure.shown)
  }

  private var setupTitle: Text {
    Text(
      "What should we call you?", tableName: "Account",
      comment: "Title of the profile setup after signing up")
  }

  private func suggestUsername() async {
    let suggestion = await session.usernameSuggestion()

    guard !Task.isCancelled else {
      return
    }

    if let suggestion {
      username = suggestion
      usernameCheck = UsernameCheck(username: normalizedUsername, status: .available)
    } else {
      asksUsername = true
    }
  }

  private var usernameStatus: UsernameStatus {
    .of(
      normalizedUsername, current: (account.user.username ?? "").lowercased(), check: usernameCheck)
  }

  private var usernameHint: UsernameHint {
    UsernameHint(normalizedUsername: normalizedUsername, usernameStatus: usernameStatus)
  }

  private func save() {
    isSaved = false

    saving.run {
      [session, isRequiredSetup, decideNext, normalizedName, normalizedUsername] in
      async let decided: Void = isRequiredSetup ? decideNext() : ()
      let outcome = await session.updateProfile(
        name: normalizedName, username: normalizedUsername)

      if outcome == .saved {
        await decided
      }

      return outcome
    } then: { outcome in
      switch outcome {
      case .saved? where isRequiredSetup:
        break
      case .saved?:
        if isBesideTheList {
          isSaved = true
        } else {
          dismiss()
        }
      case .dropped?, .failed?, nil:
        break
      }
    }
  }

  /// Setup is still saving while what comes after it is decided.
  private var isSaving: Bool {
    session.isWorking || (isRequiredSetup && saving.isRunning)
  }

  private var normalizedName: String {
    name.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private var normalizedUsername: String {
    username.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
  }

  private var isNameTooLong: Bool {
    ProfileName.isChangeTooLong(normalizedName, saved: account.user.name)
  }

  private var isChanged: Bool {
    ProfileName.isChange(name, saved: account.user.name)
      || normalizedUsername != (account.user.username ?? "").lowercased()
  }

  private var isValid: Bool {
    !normalizedName.isEmpty && !isNameTooLong && UsernameStatus.isWellFormed(normalizedUsername)
      && usernameStatus.canSave
  }
}

#Preview {
  NavigationStack {
    ProfileEditorView(
      account: CurrentAccount(
        account: AccountAccess(
          deletion: AccountDeletionRequirements(hasAppleAccount: false),
          subscription: nil),
        user: AccountUser(
          email: "hello@zoonk.com",
          id: UUID().uuidString,
          image: nil,
          name: "Zoonk User",
          username: "zoonk_user")),
      isRequiredSetup: false)
  }
  .environment(SessionStore.preview())
}

struct UsernameHint: View {
  let normalizedUsername: String
  let usernameStatus: UsernameStatus
  var body: some View {
    switch usernameStatus {
    case .checking:
      HStack(spacing: 6) {
        ProgressView()
          .controlSize(.mini)
        Text("Checking…", tableName: "Account", comment: "While a typed username is being checked")
      }
    case .available:
      Text(
        "\(normalizedUsername) is available", tableName: "Account",
        comment: "The typed username is free; the argument is the username"
      )
      .foregroundStyle(.successText)
    case .taken:
      takenUsername.foregroundStyle(.destructiveText)
    case .idle:
      usernameRules
    case .invalid:
      usernameRules
        .foregroundStyle(.destructiveText)
    }
  }

  var takenUsername: Text {
    Text("\(normalizedUsername) is already taken", tableName: "Account")
  }

  var usernameRules: Text {
    Text(
      "3–30 characters. Letters a–z, numbers, and underscores only.",
      tableName: "Account")
  }

}

extension SessionStore {
  func checkAddress(_ candidate: String) async -> UsernameCheck? {

    do {
      try await Task.sleep(for: .milliseconds(300))
    } catch {
      return nil
    }

    let isAvailable = await isUsernameAvailable(candidate)

    guard !Task.isCancelled else {
      return nil
    }

    let status: UsernameStatus = isAvailable.map { $0 ? .available : .taken } ?? .idle
    return UsernameCheck(username: candidate, status: status)
  }
}
