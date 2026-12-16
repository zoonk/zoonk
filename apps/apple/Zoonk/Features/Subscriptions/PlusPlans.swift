import StoreKit

/// Plus as the App Store sells it in the learner's country: monthly, yearly, or only one of them.
struct PlusPlans: Equatable, Sendable {
  /// Monthly first, as main orders them.
  let products: [Product]

  /// Sizes the room a price takes while it loads.
  static let placeholderPrice = "$00.00"

  static func load() async throws -> PlusPlans {
    do {
      let products = try await Product.products(for: AppStoreSubscriptionProduct.productIDs)

      return PlusPlans(
        products: AppStoreSubscriptionProduct.productIDs.compactMap { id in
          products.first { $0.id == id }
        })
    } catch StoreKitError.networkError {
      throw APIError.network
    }
  }

  /// The plan picked, or the one the App Store does sell.
  func plan(_ id: Product.ID) -> Product? {
    products.first { $0.id == id } ?? products.first
  }

  /// How much less a year costs than twelve months; nil when it doesn't.
  var yearlySavings: String? {
    guard let monthly = products.first(where: { $0.id == AppStoreSubscriptionProduct.plusMonthly }),
      let yearly = products.first(where: { $0.id == AppStoreSubscriptionProduct.plusYearly }),
      monthly.price * 12 > yearly.price
    else {
      return nil
    }

    return (monthly.price * 12 - yearly.price).formatted(yearly.priceFormatStyle)
  }
}

extension LoadState<PlusPlans> {
  var hasNoPlans: Bool {
    switch self {
    case .empty, .failed: true
    case .idle, .loading, .loaded: false
    }
  }
}
