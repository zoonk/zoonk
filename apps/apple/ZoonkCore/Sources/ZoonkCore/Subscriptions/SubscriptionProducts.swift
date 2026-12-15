public enum AppStoreSubscriptionProduct {
  public static let plusMonthly = "com.zoonk.plus.monthly"
  public static let plusYearly = "com.zoonk.plus.yearly"
  public static let productIDs = [plusMonthly, plusYearly]

  public static func isSupported(_ productID: String) -> Bool {
    productIDs.contains(productID)
  }
}
