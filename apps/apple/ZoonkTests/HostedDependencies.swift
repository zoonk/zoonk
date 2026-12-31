import Foundation
import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

extension AppDependencies {
  /// The app's dependencies for a screen a test hosts whole: signed in, with `transport` answering
  /// the API, by default as if offline, and one gray picture for every address.
  @MainActor
  static func hosted(
    transport: any ClientTransport = OfflineTransport(),
    account: CurrentAccount? = .planTestAccount,
    learnerSummaryAPI: (any LearnerSummaryAPIClient)? = nil
  ) -> AppDependencies {
    AppDependencies(
      clients: .test(transport), session: .preview(account: account),
      imageLoader: .gray, subscriptionStore: .live(), learnerSummaryAPI: learnerSummaryAPI)
  }
}

extension ImageLoader {
  /// One small picture for every address.
  static var gray: ImageLoader {
    let picture = UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).pngData {
      UIColor.gray.setFill()
      $0.fill($0.format.bounds)
    }

    return ImageLoader(apiBaseURL: URL(string: "https://api.zoonk.test")!) { request in
      let response = HTTPURLResponse(
        url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
      return (picture, response)
    }
  }
}

extension XCTestCase {
  @MainActor
  func showTabs(_ dependencies: AppDependencies, router: AppRouter) throws -> UIWindow {
    try show(AppTabView().appDependencies(dependencies).environment(router).zoonkStyles())
  }
}

extension APIClientFactory {
  static func test(_ transport: any ClientTransport) -> APIClientFactory {
    APIClientFactory(baseURL: URL(string: "https://api.zoonk.test")!, transport: transport)
  }
}

/// An API that never answers, for a screen whose test needs none of it.
struct OfflineTransport: ClientTransport {
  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    throw APIError.network
  }
}

func jsonResponse(
  _ body: String, status: HTTPResponse.Status = .ok
) -> (HTTPResponse, HTTPBody?) {
  jsonResponse(Data(body.utf8), status: status)
}

func jsonResponse(
  _ body: Data, status: HTTPResponse.Status = .ok
) -> (HTTPResponse, HTTPBody?) {
  (HTTPResponse(status: status, headerFields: [.contentType: "application/json"]), HTTPBody(body))
}
