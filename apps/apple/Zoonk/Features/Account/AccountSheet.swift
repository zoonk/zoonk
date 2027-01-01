import SwiftUI

extension EnvironmentValues {
  @Entry var sidebarHasFeedback = false
}

private enum AccountDestination: Hashable {
  case aboutYou
  case aboutYouQuestion(ProfileQuestion)
  case certificate(code: String)
  case certificates
  case createAccount
  case deleteAccount(AccountDeletionDestination)
  case logIn
  case preferences
  case plus(AccountSubscription)
  case privacy
  case profile
  case reminders
  case subscription
}

enum AccountPage: Hashable {
  case aboutYou
  case certificates
  case preferences
  case profile
  case reminders
}

extension AccountDestination {
  /// A page with nothing to show until someone logs in.
  fileprivate var needsAccount: Bool {
    switch self {
    case .aboutYou, .aboutYouQuestion, .certificate, .certificates, .plus, .privacy,
      .profile, .reminders:
      true
    case .createAccount, .deleteAccount, .logIn, .preferences, .subscription:
      false
    }
  }

  fileprivate var opensSignIn: Bool {
    self == .createAccount || self == .logIn
  }

  fileprivate var isDeletion: Bool {
    if case .deleteAccount = self { true } else { false }
  }

  fileprivate init(_ page: AccountPage) {
    switch page {
    case .aboutYou: self = .aboutYou
    case .certificates: self = .certificates
    case .preferences: self = .preferences
    case .profile: self = .profile
    case .reminders: self = .reminders
    }
  }
}

private struct AccountDeletionDestination: Hashable {
  let email: String
  let hasAppleAccount: Bool
  let subscription: AccountSubscription?
}

/// The passkey a new account is offered once its name is saved.
private struct PasskeyOffer {
  enum Step {
    /// Finding out whether to offer it, with the name's page still on screen.
    case deciding
    case offered
    /// A sheet that closes after signing in keeps the offer on screen while it goes.
    case answered
  }

  /// A slow connection never keeps a new account from the app for an offer.
  static let wait = Duration.seconds(5)

  let accountID: String
  var step = Step.deciding
}

/// Changing the view tree when the session ends would discard the deletion result.
private struct AccountSheetSizing: PresentationSizing {
  let showsHub: Bool

  func proposedSize(for root: PresentationSizingRoot, context: PresentationSizingContext)
    -> ProposedViewSize
  {
    if showsHub {
      PagePresentationSizing.page.proposedSize(for: root, context: context)
    } else {
      FormPresentationSizing.form.proposedSize(for: root, context: context)
    }
  }
}

struct AccountSheet: View {
  /// Sign-in instead of the hub, for a guest or a visitor. Any sign-in made in the sheet closes it
  /// once the profile is set up.
  let signsIn: Bool
  private let onSignedIn: (() -> Void)?

  @Environment(\.dismiss) private var dismiss
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PasskeysStore.self) private var passkeys
  @Environment(SessionStore.self) private var session
  @State private var isFeedbackPresented = false
  @State private var isPlainFeedbackPresented = false
  @State private var path = [AccountDestination]()
  @State private var isBeside = false
  @State private var opensAt: AccountDestination?
  @State private var passkeyOffer: PasskeyOffer?
  @State private var signingOut = VisitRequest<AccountFailure>()

  /// `page` opens over the hub as if picked there, so back leads to the hub.
  init(signsIn: Bool = false, page: AccountPage? = nil, onSignedIn: (() -> Void)? = nil) {
    self.signsIn = signsIn
    self.onSignedIn = onSignedIn
    _opensAt = State(initialValue: page.map(AccountDestination.init))
  }

  var body: some View {
    PaneBeside(isAvailable: isShowingHub) {
      NavigationStack {
        accountContent(sectionOpen: AccountSectionOpen(shown: path.first, open: show))
      }
    } content: { isBeside in
      // Beside the list a section is always open over this root.
      NavigationStack(path: $path) {
        Group {
          if isBeside {
            Color.clear
          } else {
            accountContent(sectionOpen: nil)
          }
        }
        .toolbar {
          if !isBeside, !isSettingUp {
            ToolbarItem(placement: .topBarTrailing) {
              closeButton
            }
          }
        }
        .navigationDestination(for: AccountDestination.self) { destination in
          page(destination, isBeside: isBeside)
        }
      }
      .onChange(of: isBeside, initial: true) {
        self.isBeside = isBeside
        openDefaultSectionBeside()
      }
    }
    // Pushed once the hub is in place: a stack that starts at the page lays its list out without
    // the sheet's trailing margin.
    .onChange(of: isShowingHub, initial: true) {
      if let opensAt, isShowingHub {
        show(opensAt)
        self.opensAt = nil
      }
    }
    .onChange(of: session.state) { previous, state in
      reconcileNavigation(from: previous, to: state)
    }
    .onVisitEnd { signingOut.leave() }
    .onChange(of: path) { previous, path in
      // Alone, a page covers the settings list and its line.
      if !isBeside, !path.isEmpty {
        signingOut.leave()
      }

      // Closing a deletion's result leaves nothing of the deleted account to show.
      if session.account == nil, previous.contains(where: \.isDeletion),
        !path.contains(where: \.isDeletion), previous.starts(with: path)
      {
        self.path.removeAll()
      }

      openDefaultSectionBeside()
    }
    .interactiveDismissDisabled(isSettingUp)
    .presentationDetents([.large])
    .presentationDragIndicator(isSettingUp ? .hidden : .visible)
    .presentationSizing(AccountSheetSizing(showsHub: isShowingHub))
    .helpSheet(isPresented: $isFeedbackPresented)
    .feedbackSheet(
      isPresented: $isPlainFeedbackPresented, context: FeedbackContext(screen: "account-menu")
    )
    .task {
      await session.reconcileSynchronizedCredential()
    }
    .onChange(of: isSignedInForGood) { wasSignedIn, isSignedIn in
      guard wasSignedIn == false, isSignedIn == true else {
        return
      }

      // From the hub, as on main, a sign-in stays in Settings: a guest who signed in to subscribe
      // stays on the offer.
      if signsIn {
        dismiss()
        onSignedIn?()
      } else {
        path.removeAll(where: \.opensSignIn)
      }
    }
  }

  /// A visitor has the settings that need no account, as on main.
  private var isShowingHub: Bool {
    switch session.state {
    case .signedIn: isGuest ? !signsIn : !isSettingUp
    case .signedOut: !signsIn
    case .restoring, .unavailable: false
    }
  }

  private func show(_ section: AccountDestination) {
    withTransaction(\.disablesAnimations, true) {
      path = [section]
    }
  }

  /// As main: the profile, or preferences for a guest or a visitor, who have none.
  private func openDefaultSectionBeside() {
    if isBeside, path.isEmpty {
      show(session.account == nil || isGuest ? .preferences : .profile)
    }
  }

  private func page(_ destination: AccountDestination, isBeside: Bool) -> some View {
    let isSection =
      switch destination {
      case .aboutYouQuestion, .certificate, .deleteAccount: false
      default: true
      }

    return self.destination(destination, isBeside: isBeside)
      // Inline like the hub: a page the sheet opens at can't take it from a hub shown before it.
      .toolbarTitleDisplayMode(.inline)
      // A deleted account leaves nothing to go back to: its page has Done.
      .navigationBarBackButtonHidden(
        isBeside && isSection || destination.isDeletion && session.account == nil
      )
      .toolbar {
        if isBeside, isSection {
          ToolbarItem(placement: .topBarTrailing) {
            closeButton
          }
        }
      }
  }

  @ViewBuilder
  private func destination(_ destination: AccountDestination, isBeside: Bool) -> some View {
    if session.state.isSignedOut, destination.needsAccount {
      LoginView()
    } else {
      accountPage(destination, isBeside: isBeside)
    }
  }

  @ViewBuilder
  private func accountPage(_ destination: AccountDestination, isBeside: Bool) -> some View {
    switch destination {
    case .aboutYou:
      AboutYouView {
        path.append(.aboutYouQuestion($0))
      }
    case .aboutYouQuestion(let question):
      AboutYouQuestionView(question: question)
    case .certificate(let code):
      CertificateScreen(code: code)
    case .certificates:
      CertificatesScreen { code in
        path.append(.certificate(code: code))
      }
    case .createAccount, .logIn:
      LoginView()
    case .deleteAccount(let deletion):
      AccountDeletionView(
        email: deletion.email,
        hasAppleAccount: deletion.hasAppleAccount,
        subscription: deletion.subscription)
    case .preferences:
      PreferencesView()
    case .privacy:
      PrivacyView(deleteAccount: deleteAccountAction)
    case .reminders:
      RemindersView {
        path.append(.createAccount)
      }
    case .profile:
      // A guest has no profile: creating the account gives them one.
      if isGuest {
        LoginView()
      } else if let account = session.account {
        ProfileEditorView(account: account, isRequiredSetup: false)
          .id(account.user.id)
      }
    case .plus(let subscription):
      PlusStatusView(subscription: subscription)
        .subscriptionPageTitle()
    case .subscription:
      SubscriptionView(restorePlacement: isBeside ? .topBarLeading : .topBarTrailing)
        .subscriptionPageTitle()
    }
  }

  /// Nil while the saved sign-in is checked or can't be: only a sign-in made in the sheet closes
  /// it.
  private var isSignedInForGood: Bool? {
    switch session.state {
    case .restoring, .unavailable: nil
    case .signedIn: !isGuest && !isSettingUp
    case .signedOut: false
    }
  }

  /// Nil for a guest, who has no account to delete.
  private var deleteAccountAction: (() -> Void)? {
    guard !isGuest, let account = session.account else {
      return nil
    }

    return { path.append(.deleteAccount(makeDeletionDestination(account))) }
  }

  private var closeButton: some View {
    Button(role: .close, action: dismiss.callAsFunction)
  }

  private var isGuest: Bool {
    learner.summary.value?.identity.isAnonymous == true
  }

  private var isSettingUp: Bool {
    guard case .signedIn(let account) = session.state, !isGuest else {
      return false
    }

    let step = offerStep(for: account)
    return account.needsProfileSetup || step == .deciding || step == .offered
  }

  private func offerStep(for account: CurrentAccount) -> PasskeyOffer.Step? {
    passkeyOffer?.accountID == account.user.id ? passkeyOffer?.step : nil
  }

  private func decideOffer(for account: CurrentAccount) async {
    passkeyOffer = PasskeyOffer(accountID: account.user.id)
    let mayOffer = await within(PasskeyOffer.wait) { [passkeys] in
      await passkeys.mayOffer(with: PasskeyPrompt())
    }

    if mayOffer == true {
      passkeyOffer?.step = .offered
    } else {
      passkeyOffer = nil
    }
  }

  @ViewBuilder
  private func accountContent(sectionOpen: AccountSectionOpen?) -> some View {
    switch session.state {
    case .restoring:
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .navigationTitle(accountTitle)
        .toolbarTitleDisplayMode(.inline)
    case .signedOut where signsIn, .signedIn where signsIn && isGuest:
      LoginView()
    case .signedOut:
      settingsHub(account: nil, sectionOpen: sectionOpen)
    case .signedIn(let account):
      // A guest's anonymous account has no name to set up: the hub offers "Create a free account".
      let step = isGuest ? nil : offerStep(for: account)

      if (account.needsProfileSetup && !isGuest) || step == .deciding {
        ProfileEditorView(account: account, isRequiredSetup: true) {
          await decideOffer(for: account)
        }
        .id(account.user.id)
      } else if step == .offered || (step == .answered && signsIn) {
        PasskeyOfferView { passkeyOffer?.step = .answered }
      } else {
        settingsHub(account: account, sectionOpen: sectionOpen)
      }
    case .unavailable:
      AccountUnavailable()
        .navigationTitle(accountTitle)
        .toolbarTitleDisplayMode(.inline)
    }
  }

  private func settingsHub(account: CurrentAccount?, sectionOpen: AccountSectionOpen?) -> some View
  {
    SettingsHubView(
      account: account,
      sectionOpen: sectionOpen,
      signingOut: signingOut,
      showHelp: { isFeedbackPresented = true },
      sendFeedback: { isPlainFeedbackPresented = true }
    )
    .navigationTitle(
      Text("Settings", tableName: "Account", comment: "Title of the settings hub")
    )
    .toolbarTitleDisplayMode(.inline)
  }

  private var accountTitle: Text {
    Text("Account", tableName: "Account", comment: "Account sheet navigation title")
  }

  /// Leaves a local deletion result visible until the user dismisses it, and the open pages to
  /// the same learner's updated or restored account.
  private func reconcileNavigation(
    from previous: AccountSessionState, to state: AccountSessionState
  ) {
    switch state {
    case .signedIn(let account)
    where previous == .restoring || previous == .unavailable
      || previous.account?.user.id == account.user.id:
      break
    // A sign-in from a page that needs an account stays on it, as main's login returns to it, once
    // the profile is set up.
    case .signedIn(let account)
    where !signsIn && (previous.isSignedOut || path.last?.opensSignIn == true):
      path.removeAll(where: \.opensSignIn)

      if account.needsProfileSetup {
        opensAt = path.last
        path.removeAll()
      }
    case .signedIn:
      if path.last != .subscription {
        path.removeAll()
      }
    case .signedOut, .unavailable:
      if path.last?.isDeletion != true {
        path.removeAll()
      }
    case .restoring:
      break
    }
  }

}

struct AccountUnavailable: View {
  @Environment(SessionStore.self) private var session

  var body: some View {
    GateScreen(
      title: Text(
        "Account unavailable",
        tableName: "Account",
        comment: "Title shown when the saved account cannot be loaded"),
      symbol: "wifi.exclamationmark"
    ) {
      Text(
        "You’re still logged in. Check your connection and try again.",
        tableName: "Account",
        comment: "Explains that a temporary account load failure did not remove the session")
    }
    .headsPage()
    .bottomBar {
      BusyButton(isBusy: session.isWorking) {
        Task {
          await session.retryRestore()
        }
      } label: {
        Text("Try again", tableName: "Account", comment: "Retries loading the saved account")
      }
      .buttonStyle(.mainAction)
    }
    .lonePage()
  }
}

/// A guest gets "Create a free account" and "Log in" instead of logging out, which would lose their
/// plan, and a visitor, with no `account`, gets "Log in".
private struct SettingsHubView: View {
  @Environment(\.sidebarHasFeedback) private var sidebarHasFeedback
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @Environment(StudyRemindersStore.self) private var reminders
  @Environment(SettingsStore.self) private var settings
  @ScaledMetric(relativeTo: .body) private var avatarSize = 56.0
  @ScaledMetric(relativeTo: .body) private var buddySize = 28.0

  let account: CurrentAccount?
  let sectionOpen: AccountSectionOpen?
  let signingOut: VisitRequest<AccountFailure>
  let showHelp: () -> Void
  let sendFeedback: () -> Void

  var body: some View {
    ZoonkList {
      // Where an account holder's name is, as main's phone list does.
      Section {
        if let account, !isGuest {
          AccountSectionLink(destination: .profile, sectionOpen: sectionOpen) {
            ListRow(
              Text(account.user.preferredName).fontWeight(.semibold),
              description: Text(account.user.email),
              stackedLeadingSpacing: 8
            ) {
              AccountAvatar(user: account.user, size: avatarSize)
                .accessibilityHidden(true)
            }
          }
          .listBlock()
          Button {
            router.sheet = nil
            router.open(.ownPage())
          } label: {
            ListRow(
              Text(
                "Your page", tableName: "People", comment: "Opens your own public or private page.")
            ) { RowSymbol("person.text.rectangle") }.disclosureChevron()
          }
        } else {
          if account != nil {
            AccountSectionLink(destination: .createAccount, sectionOpen: sectionOpen) {
              ListRow(LocalizedStringResource("Create a free account", table: "Account")) {
                RowSymbol("person.badge.plus")
              } trailing: {
                EmptyView()
              }
            }
          }

          AccountSectionLink(destination: .logIn, sectionOpen: sectionOpen) {
            ListRow(LocalizedStringResource("Log in", table: "Account")) {
              RowSymbol("person.crop.circle")
            } trailing: {
              EmptyView()
            }
          }
        }
      }

      if account != nil {
        Section {
          // A tab's page, not a settings page: it opens where the tab's pages do, as main's menu does.
          Button {
            router.sheet = nil
            router.open(.statistics())
          } label: {
            ListRow(AppTab.statistics.title) {
              RowSymbol(AppTab.statistics.systemImage)
            } trailing: {
              EmptyView()
            }
            .disclosureChevron()
          }
          .foregroundStyle(.primary)

          AccountSectionLink(destination: .certificates, sectionOpen: sectionOpen) {
            ListRow(
              LocalizedStringResource(
                "Certificates", table: "Account",
                comment: "Settings row for the learner's certificates")
            ) {
              RowSymbol("rosette")
            } trailing: {
              EmptyView()
            }
          }
        }
      }

      Section {
        AccountSectionLink(destination: .preferences, sectionOpen: sectionOpen) {
          ListRow(
            LocalizedStringResource(
              "Preferences", table: "Account",
              comment:
                "[app-settings] A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”."
            )
          ) {
            RowSymbol("slider.horizontal.3")
          } trailing: {
            if let buddy = learner.summary.value?.buddy {
              BuddyFace(kind: buddy.kind, glasses: buddy.glasses)
                .frame(width: buddySize, height: buddySize)
            }
          }
        }

        AccountSectionLink(destination: .reminders, sectionOpen: sectionOpen) {
          ListRow(
            LocalizedStringResource(
              "Reminders", table: "Account", comment: "Settings row for study reminders")
          ) {
            RowSymbol("bell")
          } trailing: {
            if let reminder = reminders.reminder.value {
              RemindersValue(isOn: reminder.emailOn || reminder.pushOn, time: reminder.time)
            }
          }
        }

        AccountSectionLink(destination: .aboutYou, sectionOpen: sectionOpen) {
          ListRow(
            LocalizedStringResource(
              "About you", table: "Account",
              comment: "Settings row for what the learner told Zoonk about themselves")
          ) {
            RowSymbol("person")
          } trailing: {
            if let profile = settings.profileQuestions.value, let sayings = settings.sayings.value {
              AboutYouValue(count: AboutYouCount(profile: profile, sayings: sayings))
            }
          }
        }

        AccountSectionLink(destination: .privacy, sectionOpen: sectionOpen) {
          ListRow(
            LocalizedStringResource(
              "Privacy", table: "Settings",
              comment: "[privacy-settings] Settings row for the Privacy page")
          ) {
            RowSymbol("shield")
          } trailing: {
            EmptyView()
          }
        }
      }

      Section {
        AccountSubscriptionRow(
          subscription: account?.account.subscription,
          hasPlus: learner.summary.value?.tier == .plus,
          sectionOpen: sectionOpen)

        contactRow(
          LocalizedStringResource(
            "Help", table: "Account",
            comment: "[support] Settings row that opens the form to write to Zoonk"),
          symbol: "lifepreserver", action: showHelp)

        if !sidebarHasFeedback {
          contactRow(
            LocalizedStringResource("Send feedback", table: "Feedback"),
            symbol: "bubble.left", action: sendFeedback)
        }
      }

      if account != nil, !isGuest {
        Section {
          BusyButton(isBusy: session.isWorking, isRow: true) {
            signingOut.run { [session] in await session.signOut() }
          } label: {
            ListRow(
              LocalizedStringResource(
                "Log out", table: "Account", comment: "Account log-out action")
            ) {
              RowSymbol("rectangle.portrait.and.arrow.right")
            } trailing: {
              EmptyView()
            }
          }
          .foregroundStyle(.primary)
        }
      }

      if let failure = signingOut.outcome ?? session.failure {
        Section {
          AccountFailureMessage(failure: failure, alignment: .leading)
        }
      }
    }
    .loads(reminders.reminder, refreshable: false)
    .loads(settings.profileQuestions, refreshable: false)
    .loads(settings.sayings, refreshable: false)
  }

  private func contactRow(
    _ title: LocalizedStringResource, symbol: String, action: @escaping () -> Void
  ) -> some View {
    Button(action: action) {
      ListRow(title) {
        RowSymbol(symbol)
      } trailing: {
        EmptyView()
      }
      .disclosureChevron()
    }
    .foregroundStyle(.primary)
  }

  private var isGuest: Bool {
    learner.summary.value?.identity.isAnonymous == true
  }
}

private struct RemindersValue: View {
  let isOn: Bool
  let time: String

  var body: some View {
    Group {
      if isOn {
        Text(ReminderTime.formatted(time))
      } else {
        Text(
          "Off", tableName: "Account",
          comment:
            "[setting] Study reminders are off: the value beside the Reminders row in Settings")
      }
    }
    .typeStyle(.data)
  }
}

/// How many of the About you questions have an answer, such as "4 of 11".
private struct AboutYouValue: View {
  let count: AboutYouCount

  var body: some View {
    Text(
      "\(count.answered) of \(count.total)", tableName: "Account",
      comment:
        "Beside the About you row in Settings: how many of its questions the learner answered, such as “4 of 11”."
    )
    .typeStyle(.data)
  }
}

private struct AccountSectionOpen {
  let shown: AccountDestination?
  let open: (AccountDestination) -> Void
}

/// Beside the sections a row shows its section there instead of pushing it.
private struct AccountSectionLink<Label: View>: View {
  let destination: AccountDestination?
  let sectionOpen: AccountSectionOpen?
  @ViewBuilder let label: Label

  var body: some View {
    if let sectionOpen, let destination {
      let isShown = sectionOpen.shown == destination

      Button {
        sectionOpen.open(destination)
      } label: {
        label
          .disclosureChevron()
      }
      .foregroundStyle(.primary)
      .currentRow(isShown)
      .accessibilityAddTraits(isShown ? .isSelected : [])
    } else {
      RowLink(value: destination) {
        label
      }
    }
  }
}

/// Captured in the navigation value so the deletion result stays visible after the session is removed.
private func makeDeletionDestination(_ account: CurrentAccount) -> AccountDeletionDestination {
  AccountDeletionDestination(
    email: account.user.email,
    hasAppleAccount: account.account.deletion.hasAppleAccount,
    subscription: account.account.subscription)
}

/// The row of somebody with Plus, bought or paid for by their company, shows the plain value "Plus";
/// a free learner's shows nothing.
private struct AccountSubscriptionRow: View {
  let subscription: AccountSubscription?
  let hasPlus: Bool
  let sectionOpen: AccountSectionOpen?

  var body: some View {
    AccountSectionLink(destination: destination, sectionOpen: sectionOpen) {
      ListRow(
        LocalizedStringResource(
          "Subscription", table: "Account", comment: "Account option for subscription")
      ) {
        RowSymbol("sparkles")
      } trailing: {
        if hasPlus || subscription != nil {
          Text(
            "Plus", tableName: "Account",
            comment:
              "The plan's name beside Subscription in a menu, shown only to subscribers: the plan they have."
          )
          .typeStyle(.meta)
        }
      }
    }
  }

  private var destination: AccountDestination {
    subscription.map(AccountDestination.plus) ?? .subscription
  }
}

#Preview {
  AccountSheet()
    .environment(SessionStore.preview())
    .environment(AppStoreSubscriptionStore.live())
}
