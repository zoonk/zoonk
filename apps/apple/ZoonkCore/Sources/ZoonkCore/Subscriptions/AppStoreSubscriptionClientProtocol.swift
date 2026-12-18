import Foundation

public struct AppStoreSubscriptionTransactionVersion: Hashable, Sendable {
  public let signedDate: Date
  public let transactionID: UInt64

  public init(signedDate: Date, transactionID: UInt64) {
    self.signedDate = signedDate
    self.transactionID = transactionID
  }
}

public struct AppStoreSubscriptionTransaction: Sendable {
  public let productID: String
  public let signedDate: Date
  public let signedTransaction: String
  public let transactionID: UInt64

  private let finishAction: @Sendable () async -> Void

  public init(
    productID: String,
    signedDate: Date,
    signedTransaction: String,
    transactionID: UInt64,
    finish: @escaping @Sendable () async -> Void
  ) {
    self.productID = productID
    self.signedDate = signedDate
    self.signedTransaction = signedTransaction
    self.transactionID = transactionID
    finishAction = finish
  }

  public func finish() async {
    await finishAction()
  }

  public var version: AppStoreSubscriptionTransactionVersion {
    AppStoreSubscriptionTransactionVersion(
      signedDate: signedDate,
      transactionID: transactionID)
  }
}

public enum AppStoreSubscriptionPurchaseOutcome: Sendable {
  case cancelled
  case failed
  case pending
  case purchased(AppStoreSubscriptionTransaction)
  case unverified
}

public protocol AppStoreSubscriptionClient: Sendable {
  func currentEntitlements() async -> [AppStoreSubscriptionTransaction]
  func observeTransactionUpdates(
    _ receive: @escaping @Sendable (AppStoreSubscriptionTransaction) async -> Void
  ) async
  func restorePurchases() async throws
  /// Purchases the account server hasn't recorded yet.
  func unfinishedTransactions() async -> [AppStoreSubscriptionTransaction]
}
