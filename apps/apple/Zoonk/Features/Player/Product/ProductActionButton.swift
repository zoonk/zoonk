import SwiftUI

struct ProductActionButton: View {
  @Environment(AppRouter.self) private var router

  let action: ProductAction
  /// Return opens it.
  var isMain = true
  /// When it came up where Continue was.
  var arrivedAt: ContinuousClock.Instant?
  var pressed: () -> Void = {}

  var body: some View {
    Button {
      guard !SecondTap.cameUnseen(at: arrivedAt) else { return }
      pressed()
      router.open(action)
    } label: {
      if isMain {
        TaskActionLabel(Text(verbatim: action.label))
      } else {
        Text(verbatim: action.label)
      }
    }
  }
}

/// Main's inline `ProductAction`: a screen can open the place it's about. Its bar keeps the way on.
struct ProductPlaceLink: View {
  @Environment(AppRouter.self) private var router

  let action: ProductAction
  var pressed: () -> Void = {}

  var body: some View {
    Button {
      pressed()
      router.open(action)
    } label: {
      Label {
        Text(verbatim: action.label)
      } icon: {
        Image(systemName: "arrow.up.right")
      }
    }
    .labelStyle(.trailingIcon)
    .buttonStyle(.outline)
    .controlSize(.large)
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
