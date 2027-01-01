import SwiftUI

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

  func open(_ action: ProductAction) {
    guard let url = URL(string: action.url), let scheme = url.scheme?.lowercased(),
      ["https", "mailto", "tel"].contains(scheme)
    else { return }

    if let host = url.host()?.lowercased(), Self.ownHosts.contains(host), open(url: url) { return }

    UIApplication.shared.open(url)
  }
}
