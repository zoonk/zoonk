#if DEBUG
  import SwiftUI
  import XCTest

  @testable import Zoonk

  @MainActor
  final class LayoutHostVisibilityTests: XCTestCase {
    func testFullyTransparentAncestorHidesItsCaptureHost() throws {
      let window = try show(Color.clear)
      let ancestor = UIView()
      let probe = UIView()
      window.rootViewController?.view.addSubview(ancestor)
      ancestor.addSubview(probe)

      ancestor.alpha = 0.5
      XCTAssertTrue(LayoutHosts.isOnScreen(probe, in: window, top: window.topScreen))

      ancestor.alpha = 0
      XCTAssertFalse(LayoutHosts.isOnScreen(probe, in: window, top: window.topScreen))
    }

    func testSwiftUICaptureHostsOnlyCountContentThatDraws() async throws {
      let window = try show(
        VStack {
          VisibilityProbe(name: "visible")
          VisibilityProbe(name: "hidden").hidden()
          VisibilityProbe(name: "transparent").opacity(0)
          VisibilityProbe(name: "dimmed").opacity(0.5)
        }
      )
      try await waitForLayout(in: window)

      let shown = requestViews(VisibilityProbe.Host.self, in: window)
        .filter { LayoutHosts.isOnScreen($0, in: window, top: window.topScreen) }
        .map(\.name)

      XCTAssertEqual(Set(shown), ["visible", "dimmed"])
    }
  }

  private struct VisibilityProbe: UIViewRepresentable {
    let name: String

    func makeUIView(context: Context) -> Host {
      let view = Host()
      view.name = name
      return view
    }

    func updateUIView(_ uiView: Host, context: Context) {}

    final class Host: UIView {
      var name = ""
    }
  }
#endif
