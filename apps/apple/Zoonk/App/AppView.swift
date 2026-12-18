import SwiftUI

struct AppView: View {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(\.timeZone) private var timeZone
  @Environment(BuddyStore.self) private var buddy
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(TodayStore.self) private var today
  @Environment(PushNotifications.self) private var notifications
  @Environment(SessionStore.self) private var session
  @Environment(StudyRemindersStore.self) private var reminders
  @Environment(AppStoreSubscriptionStore.self) private var subscriptions
  @State private var wasInBackground = false

  var body: some View {
    AppTabView()
      .task {
        await session.restore()
      }
      .task {
        await subscriptions.observeTransactionUpdates(
          synchronizationScope: { session.account?.user.id },
          synchronize: { signedTransaction, expectedAccountID in
            await session.synchronizeAppleSubscription(
              signedTransaction: signedTransaction,
              expectedAccountID: expectedAccountID)
          })
      }
      .task(id: session.account?.user.id) {
        guard session.account != nil else {
          return
        }

        await subscriptions.reconcileCurrentEntitlements(
          synchronizationScope: session.account?.user.id
        ) { signedTransaction, expectedAccountID in
          await session.synchronizeAppleSubscription(
            signedTransaction: signedTransaction,
            expectedAccountID: expectedAccountID)
        }
      }
      .task(id: session.authenticatedSession) {
        if session.authenticatedSession != nil {
          await reminders.refreshPhoneToken()
        }
      }
      // A purchase's alert is for the sign-in it was made for, even when it came while another
      // screen was open.
      .onChange(of: session.authenticatedSession) {
        subscriptions.clearAlert()
      }
      .onChange(of: timeZone.identifier) {
        today.today.invalidate()
        learner.summary.invalidate()
        buddy.status.invalidate()
      }
      .onChange(of: scenePhase, initial: true) { _, scenePhase in
        reconcileOnReturn(scenePhase)

        if scenePhase == .active {
          Task {
            await notifications.clearDeliveredReminders()
          }
        }
      }
  }

  /// iCloud Keychain brings sign-ins and sign-outs from the learner's other Apple devices, and a
  /// purchase the server couldn't record gets another try. Launch's first activation skips this:
  /// `restore()` just read the Keychain, and launch reconciles every entitlement.
  private func reconcileOnReturn(_ scenePhase: ScenePhase) {
    switch scenePhase {
    case .background:
      wasInBackground = true
    case .active where wasInBackground:
      wasInBackground = false

      Task {
        await session.reconcileSynchronizedCredential()

        await subscriptions.reconcileUnfinishedTransactions(
          owner: { session.subscriptionOwner },
          synchronize: { signedTransaction, expectedAccountID in
            await session.synchronizeAppleSubscription(
              signedTransaction: signedTransaction,
              expectedAccountID: expectedAccountID)
          })
      }
    default:
      break
    }
  }
}

#Preview {
  let dependencies = AppDependencies(
    clients: .live(baseURL: AppConfiguration.current.apiBaseURL),
    session: .preview(),
    imageLoader: .live(),
    subscriptionStore: .live())

  AppView()
    .appDependencies(dependencies)
    .environment(AppRouter())
}
