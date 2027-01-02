import SwiftUI

struct ProductActionButton: View {
  @Environment(\.openProduct) private var open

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
      open(action)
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
  @Environment(\.openProduct) private var open

  let action: ProductAction
  var pressed: () -> Void = {}

  var body: some View {
    Button {
      pressed()
      open(action)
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

/// Opens what a screen of a company's lesson leads to: one of Zoonk's own pages inside the app, and the rest outside it.
struct OpenProduct {
  private static let ownHosts: Set<String> = ["zoonk.com", "www.zoonk.com"]

  /// Whether the app has a place for one of Zoonk's own pages.
  var inside: @MainActor (URL) -> Bool = { _ in false }

  @MainActor
  func callAsFunction(_ action: ProductAction) {
    guard let url = URL(string: action.url), let scheme = url.scheme?.lowercased(),
      ["https", "mailto", "tel"].contains(scheme)
    else { return }

    if let host = url.host()?.lowercased(), Self.ownHosts.contains(host), inside(url) { return }

    UIApplication.shared.open(url)
  }
}

extension EnvironmentValues {
  @Entry var openProduct = OpenProduct()
}
