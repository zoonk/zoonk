// The Mac's StoreKitTest is built for macOS, not for the iPad app that runs there.
#if !targetEnvironment(macCatalyst)
  import HTTPTypes
  import OpenAPIRuntime
  import StoreKitTest
  import SwiftUI
  import XCTest

  @testable import Zoonk

  /// Review pictures of the Subscription sheet a free learner and a visitor get, top and end, with the
  /// local StoreKit products, which a simulator launch outside Xcode can't load. Written only on
  /// demand: `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test
  /// ONLY_TESTING=ZoonkTests/SubscriptionStoreShots`.
  @MainActor
  final class SubscriptionStoreShots: XCTestCase {
    func testWritesPictures() async throws {
      guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
        throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
      }

      let folder = URL(fileURLWithPath: path)
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

      let products = try SKTestSession(
        contentsOf: XCTUnwrap(
          Bundle(for: Self.self).url(forResource: "Subscriptions", withExtension: "storekit")))
      products.resetToDefaultState()
      products.clearTransactions()
      products.disableDialogs = true

      for (name, scheme, size) in [
        ("subscription-store.light", ColorScheme.light, DynamicTypeSize.large),
        ("subscription-store.dark", .dark, .large),
        ("subscription-store.large-text", .light, .accessibility3),
      ] {
        try await write(scheme: scheme, size: size, to: folder.appending(path: "\(name).png"))
      }
      try await write(
        scheme: .light, size: .large, to: folder.appending(path: "visitor.png"), account: nil)
    }

    private func write(
      scheme: ColorScheme, size: DynamicTypeSize, to file: URL,
      account: CurrentAccount? = .freeLearner
    ) async throws {
      let dependencies = AppDependencies(
        clients: APIClientFactory(
          baseURL: URL(string: "https://api.zoonk.test")!, transport: FreeLearnerServer()),
        session: .preview(account: account), imageLoader: .live(), subscriptionStore: .live())
      let window = try show(
        Color(.background)
          .ignoresSafeArea()
          .sheet(isPresented: .constant(true)) {
            AppSheetView(sheet: .subscription)
              .appDependencies(dependencies)
              .environment(AppRouter())
              .dynamicTypeSize(size)
              .preferredColorScheme(scheme)
          }
          .measuresWindow())
      window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
      try await Task.sleep(for: .seconds(4))

      try picture(of: window).write(to: file)

      let page = try XCTUnwrap(
        requestViews(UIScrollView.self, in: window).max {
          $0.contentSize.height < $1.contentSize.height
        },
        "StoreKit ignores the local products on a simulator's first run of the app: run it again")
      // The page measures its last rows only once they're near, so its end moves as it scrolls.
      for _ in 0..<3 {
        page.setContentOffset(
          CGPoint(
            x: page.contentOffset.x,
            y: page.contentSize.height - page.bounds.height + page.adjustedContentInset.bottom),
          animated: false)
        try await Task.sleep(for: .milliseconds(300))
      }
      try picture(of: window).write(
        to: file.deletingPathExtension().appendingPathExtension("end.png"))
      window.isHidden = true
    }

    private func picture(of window: UIWindow) throws -> Data {
      let format = UIGraphicsImageRendererFormat()
      format.scale = 3
      let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      return try XCTUnwrap(image.pngData())
    }
  }

  extension CurrentAccount {
    fileprivate static let freeLearner = CurrentAccount(
      account: AccountAccess(
        deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
      user: AccountUser(
        email: "learner@zoonk.test", id: "7846d3f5-b9c4-4ded-b283-35f70a48af86", image: nil,
        name: "Learner", username: "learner"))
  }

  /// A free learner partway through the month, with no Plus from the website.
  private struct FreeLearnerServer: ClientTransport {
    private static func item(_ kind: String, remaining: Int, daily: Int?, rolling: Int?) -> String {
      let limit = { (value: Int?) in value.map(String.init) ?? "null" }

      return """
        {"kind": "\(kind)", "remaining": \(remaining), "dailyLimit": \(limit(daily)),
         "rollingLimit": \(limit(rolling)), "totalLimit": null, "fairUseDailyLimit": null,
         "usedToday": 0, "usedLast30Days": 0, "usedTotal": 0, "availableAt": null}
        """
    }

    func send(
      _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
    ) async throws -> (HTTPResponse, HTTPBody?) {
      let json: String

      switch operationID {
      case "getFreePlan":
        json = """
          {"activeGoals": 1, "guestLessons": 3, "lessonsPer30Days": 30, "tutorMessagesPerDay": 5,
           "tutorMessagesPer30Days": 50, "uploadsPerDay": 3}
          """
      case "getCurrentUserAllowance":
        json = """
          {"tier": "free", "activeGoals": {"limit": 1, "used": 1},
           "coveredBy": null, "examPrep": {"includesMockExams": false}, "generatedLessons": null,
           "resets": {"day": "2026-12-15T00:00:00.000Z"},
           "items": [
             \(Self.item("lessonStart", remaining: 12, daily: nil, rolling: 30)),
             \(Self.item("upload", remaining: 2, daily: 3, rolling: nil)),
             \(Self.item("tutorMessage", remaining: 4, daily: 5, rolling: 50))
           ]}
          """
      case "getStripeSubscriptionCancellation":
        return (HTTPResponse(status: .notFound), nil)
      default: throw APIError.network
      }

      return (
        HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]), HTTPBody(json)
      )
    }
  }
#endif
