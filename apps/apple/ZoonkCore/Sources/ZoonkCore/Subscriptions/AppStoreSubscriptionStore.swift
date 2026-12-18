import Observation

public enum AccountSubscriptionSynchronizationResult: Equatable, Sendable {
  case accountMismatch
  case authenticationRequired
  case failed
  case invalidPurchase
  case synchronizedActive
  case synchronizedInactive

  public var isDurablySynchronized: Bool {
    switch self {
    case .synchronizedActive, .synchronizedInactive:
      return true
    case .accountMismatch, .authenticationRequired, .failed, .invalidPurchase:
      return false
    }
  }
}

/// Who a purchase or restore is for: the account the server must match, and the sign-in whose screen
/// shows the result. A replaced credential for the same account is a different owner.
public struct AppStoreSubscriptionOwner: Equatable, Sendable {
  public let accountID: String
  public let session: AuthenticatedSession

  public init(accountID: String, session: AuthenticatedSession) {
    self.accountID = accountID
    self.session = session
  }
}

public enum AppStoreSubscriptionAlert: Equatable {
  case accountMismatch
  case authenticationRequired
  case invalidPurchase
  case noActiveSubscriptionFound
  case noPurchasesFound
  case purchaseFailed
  case purchasesRestored
  case restoreFailed
  case synchronizationFailed
  case verificationFailed

  /// A purchase or its sync that failed, rather than a state the alert explains.
  public var isFailure: Bool {
    switch self {
    case .invalidPurchase, .purchaseFailed, .restoreFailed, .synchronizationFailed,
      .verificationFailed:
      true
    case .accountMismatch, .authenticationRequired, .noActiveSubscriptionFound, .noPurchasesFound,
      .purchasesRestored:
      false
    }
  }
}

@MainActor
@Observable
public final class AppStoreSubscriptionStore {
  public private(set) var alert: AppStoreSubscriptionAlert?
  public private(set) var isPurchasing = false
  public private(set) var isRestoring = false

  private let client: any AppStoreSubscriptionClient
  private let synchronizationCoordinator = AppStoreSubscriptionSynchronizationCoordinator()

  public init(client: any AppStoreSubscriptionClient) {
    self.client = client
  }

  /// One purchase at a time across the app's windows, so a second tap never pays twice. True only
  /// when Plus reached the owner that is still signed in.
  public func purchase(
    _ buy: @MainActor () async -> AppStoreSubscriptionPurchaseOutcome,
    owner: @MainActor @Sendable () -> AppStoreSubscriptionOwner?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async -> Bool {
    guard !isPurchasing else {
      return false
    }

    isPurchasing = true
    defer { isPurchasing = false }

    return await handlePurchase(await buy(), owner: owner, synchronize: synchronize)
  }

  func handlePurchase(
    _ outcome: AppStoreSubscriptionPurchaseOutcome,
    owner: @MainActor @Sendable () -> AppStoreSubscriptionOwner?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async -> Bool {
    switch outcome {
    case .cancelled, .pending:
      return false
    case .failed:
      alert = .purchaseFailed
      return false
    case .unverified:
      alert = .verificationFailed
      return false
    case .purchased(let transaction):
      let purchaser = owner()
      let result = await synchronizationCoordinator.process(
        transaction: transaction,
        synchronizationScope: purchaser?.accountID,
        synchronize: synchronize)

      guard owner() == purchaser else {
        return false
      }

      alert = getAlert(for: result)
      return result == .synchronizedActive
    }
  }

  public func observeTransactionUpdates(
    synchronizationScope:
      @escaping @MainActor @Sendable () -> String?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async {
    let synchronizationCoordinator = synchronizationCoordinator

    await client.observeTransactionUpdates { transaction in
      let currentSynchronizationScope = await synchronizationScope()
      _ = await synchronizationCoordinator.process(
        transaction: transaction,
        synchronizationScope: currentSynchronizationScope,
        synchronize: synchronize)
    }
  }

  public func reconcileCurrentEntitlements(
    synchronizationScope: String?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async {
    _ = await synchronizeCurrentEntitlements(
      synchronizationScope: synchronizationScope,
      using: synchronize)
  }

  /// A purchase the server couldn't record is tried again each time the learner comes back, as on
  /// Android, without asking Apple again about subscriptions the server already has. It holds
  /// Subscribe while it runs, so no checkout starts from an account read before it lands, and says
  /// how it went to the account that is still signed in.
  public func reconcileUnfinishedTransactions(
    owner: @MainActor @Sendable () -> AppStoreSubscriptionOwner?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async {
    guard let confirmer = owner() else {
      return
    }

    let transactions = await client.unfinishedTransactions()

    guard !transactions.isEmpty, !isPurchasing else {
      return
    }

    isPurchasing = true
    defer { isPurchasing = false }

    let results = await synchronizeTransactions(
      transactions,
      with: synchronizationCoordinator,
      synchronizationScope: confirmer.accountID,
      using: synchronize)

    guard owner() == confirmer else {
      return
    }

    if results.contains(.failed) {
      alert = .synchronizationFailed
    } else if alert == .synchronizationFailed {
      alert = nil
    }
  }

  public func restorePurchases(
    owner: @MainActor @Sendable () -> AppStoreSubscriptionOwner?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async {
    guard !isRestoring else {
      return
    }

    isRestoring = true
    alert = nil
    defer { isRestoring = false }

    let restorer = owner()
    let restoreAlert: AppStoreSubscriptionAlert

    do {
      try await client.restorePurchases()
      let results = await synchronizeCurrentEntitlements(
        synchronizationScope: restorer?.accountID,
        using: synchronize)
      restoreAlert = getRestoreAlert(for: results)
    } catch {
      restoreAlert = .restoreFailed
    }

    if owner() == restorer {
      alert = restoreAlert
    }
  }

  public func clearAlert() {
    alert = nil
  }

  private func synchronizeCurrentEntitlements(
    synchronizationScope: String?,
    using synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async -> [AccountSubscriptionSynchronizationResult] {
    let transactions = await client.currentEntitlements()
    let synchronizationCoordinator = synchronizationCoordinator

    return await synchronizeTransactions(
      transactions,
      with: synchronizationCoordinator,
      synchronizationScope: synchronizationScope,
      using: synchronize)
  }

  private func getAlert(
    for result: AccountSubscriptionSynchronizationResult
  ) -> AppStoreSubscriptionAlert? {
    switch result {
    case .accountMismatch:
      return .accountMismatch
    case .authenticationRequired:
      return .authenticationRequired
    case .failed:
      return .synchronizationFailed
    case .invalidPurchase:
      return .invalidPurchase
    case .synchronizedActive:
      return nil
    case .synchronizedInactive:
      return .noActiveSubscriptionFound
    }
  }

  private func getRestoreAlert(
    for results: [AccountSubscriptionSynchronizationResult]
  ) -> AppStoreSubscriptionAlert {
    if results.isEmpty {
      return .noPurchasesFound
    }

    if results.contains(.accountMismatch) {
      return .accountMismatch
    }

    if results.contains(.authenticationRequired) {
      return .authenticationRequired
    }

    if results.contains(.invalidPurchase) {
      return .invalidPurchase
    }

    if results.contains(.failed) {
      return .restoreFailed
    }

    if results.contains(.synchronizedActive) {
      return .purchasesRestored
    }

    return .noActiveSubscriptionFound
  }
}

private func synchronizeTransactions(
  _ transactions: [AppStoreSubscriptionTransaction],
  with coordinator: AppStoreSubscriptionSynchronizationCoordinator,
  synchronizationScope: String?,
  using synchronize:
    @escaping @MainActor @Sendable (String, String?) async
    -> AccountSubscriptionSynchronizationResult
) async -> [AccountSubscriptionSynchronizationResult] {
  var results = [AccountSubscriptionSynchronizationResult]()
  var synchronizedVersions = Set<AppStoreSubscriptionTransactionVersion>()

  for transaction in transactions {
    // StoreKit can expose the same active transaction through both unfinished and current
    // entitlements. Reconcile each signed version once so restore cannot submit it twice.
    guard synchronizedVersions.insert(transaction.version).inserted else {
      continue
    }

    results.append(
      await coordinator.process(
        transaction: transaction,
        synchronizationScope: synchronizationScope,
        synchronize: synchronize))
  }

  return results
}

private struct AppStoreSubscriptionSynchronizationKey: Hashable, Sendable {
  /// Account scope prevents a synchronization for one Zoonk user from being reused after an
  /// account switch.
  let synchronizationScope: String?
  let transactionVersion: AppStoreSubscriptionTransactionVersion
}

/// On the main actor with its callers, so a purchase joins the synchronization in flight in the same
/// step that read its owner.
@MainActor
private final class AppStoreSubscriptionSynchronizationCoordinator {
  private var inFlightSynchronizations = [
    AppStoreSubscriptionSynchronizationKey: Task<AccountSubscriptionSynchronizationResult, Never>
  ]()
  /// Distinct StoreKit events must update the account snapshot in order, even when completion,
  /// updates, and launch reconciliation arrive together.
  private var synchronizationTail: Task<Void, Never>?

  func process(
    transaction: AppStoreSubscriptionTransaction,
    synchronizationScope: String?,
    synchronize:
      @escaping @MainActor @Sendable (String, String?) async
      -> AccountSubscriptionSynchronizationResult
  ) async -> AccountSubscriptionSynchronizationResult {
    let synchronizationKey = AppStoreSubscriptionSynchronizationKey(
      synchronizationScope: synchronizationScope,
      transactionVersion: transaction.version)

    if let inFlightSynchronization = inFlightSynchronizations[synchronizationKey] {
      return await inFlightSynchronization.value
    }

    let previousSynchronization = synchronizationTail
    let synchronization = Task {
      await previousSynchronization?.value
      let result = await synchronize(transaction.signedTransaction, synchronizationScope)

      // Keep failed deliveries unfinished so StoreKit can offer them again after authentication
      // or network recovery.
      if result.isDurablySynchronized {
        await transaction.finish()
      }

      return result
    }
    inFlightSynchronizations[synchronizationKey] = synchronization
    synchronizationTail = Task {
      _ = await synchronization.value
    }

    let result = await synchronization.value
    inFlightSynchronizations[synchronizationKey] = nil
    return result
  }
}
