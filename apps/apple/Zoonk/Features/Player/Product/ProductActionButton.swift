import SwiftUI

/// The company's own words into its product.
struct ProductActionButton: View {
  @Environment(AppRouter.self) private var router

  let action: ProductAction
  var pressed: () -> Void = {}

  var body: some View {
    Button {
      pressed()
      router.open(action)
    } label: {
      TaskActionLabel(Text(verbatim: action.label))
    }
  }
}

extension AppRouter {
  private static let ownHosts: Set<String> = ["zoonk.com", "www.zoonk.com"]

  /// A page in the browser, a phone number or an email address. One of Zoonk's own pages has its
  /// place in the app.
  func open(_ action: ProductAction) {
    guard let url = URL(string: action.url), let scheme = url.scheme?.lowercased(),
      ["https", "mailto", "tel"].contains(scheme)
    else { return }

    if let host = url.host()?.lowercased(), Self.ownHosts.contains(host), open(url: url) { return }

    UIApplication.shared.open(url)
  }
}
