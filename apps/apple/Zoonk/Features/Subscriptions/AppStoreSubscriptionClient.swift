import StoreKit

extension AppStoreSubscriptionStore {
  static func live() -> AppStoreSubscriptionStore {
    AppStoreSubscriptionStore(client: StoreKitSubscriptionClient())
  }
}

struct StoreKitSubscriptionClient: AppStoreSubscriptionClient {
  /// Includes unfinished deliveries: Zoonk finishes a verified transaction only after the account
  /// server records it.
  func currentEntitlements() async -> [AppStoreSubscriptionTransaction] {
    let unfinished = await collectVerifiedTransactions(from: Transaction.unfinished)
    let current = await collectCurrentEntitlements()

    return unfinished + current
  }

  func observeTransactionUpdates(
    _ receive: @escaping @Sendable (AppStoreSubscriptionTransaction) async -> Void
  ) async {
    for await verification in Transaction.updates {
      guard let transaction = Self.makeTransaction(from: verification) else {
        continue
      }

      await receive(transaction)
    }
  }

  func restorePurchases() async throws {
    try await AppStore.sync()
  }

  static func purchaseOutcome(
    from result: Result<Product.PurchaseResult, Error>
  ) -> AppStoreSubscriptionPurchaseOutcome {
    switch result {
    case .failure:
      return .failed
    case .success(let purchaseResult):
      switch purchaseResult {
      case .pending:
        return .pending
      case .userCancelled:
        return .cancelled
      case .success(let verification):
        guard let transaction = makeTransaction(from: verification) else {
          return .unverified
        }

        return .purchased(transaction)
      @unknown default:
        return .failed
      }
    }
  }

  private func collectCurrentEntitlements() async -> [AppStoreSubscriptionTransaction] {
    var transactions = [AppStoreSubscriptionTransaction]()

    for productID in AppStoreSubscriptionProduct.productIDs {
      let productTransactions = await collectVerifiedTransactions(
        from: Transaction.currentEntitlements(for: productID))
      transactions.append(contentsOf: productTransactions)
    }

    return transactions
  }

  private func collectVerifiedTransactions(
    from values: Transaction.Transactions
  ) async -> [AppStoreSubscriptionTransaction] {
    var transactions = [AppStoreSubscriptionTransaction]()

    for await verification in values {
      guard let transaction = Self.makeTransaction(from: verification) else {
        continue
      }

      transactions.append(transaction)
    }

    return transactions
  }

  private static func makeTransaction(
    from verification: VerificationResult<Transaction>
  ) -> AppStoreSubscriptionTransaction? {
    guard case .verified(let transaction) = verification,
      AppStoreSubscriptionProduct.isSupported(transaction.productID)
    else {
      return nil
    }

    return AppStoreSubscriptionTransaction(
      productID: transaction.productID,
      signedDate: transaction.signedDate,
      signedTransaction: verification.jwsRepresentation,
      transactionID: transaction.id
    ) {
      await transaction.finish()
    }
  }
}
