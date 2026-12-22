import Foundation

enum AccountLinks {
  static let appleAccountAuthorizations = URL(string: "https://support.apple.com/102571")!
  static let blog = URL(string: "https://blog.zoonk.com")!
  /// Zoonk's site for companies.
  static let brands = URL(string: "https://brands.zoonk.com")!
  static var fairUse: URL { mainPage("/terms#fair-use") }
  static var privacy: URL { mainPage("/privacy") }
  static var subscription: URL { mainPage("/subscription") }
  static var support: URL { mainPage("/support") }
  static var terms: URL { mainPage("/terms") }

  private static func mainPage(_ path: String) -> URL {
    URL(string: "https://www.zoonk.com/\(currentCourseCatalogLanguage())\(path)")!
  }
}

enum StoreSubscriptionProvider: String {
  case apple
  case google
}
