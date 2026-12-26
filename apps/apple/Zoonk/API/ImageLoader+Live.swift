import Foundation

extension ImageLoader {
  static func live(configuration: AppConfiguration = .current) -> ImageLoader {
    let sessionConfiguration = URLSessionConfiguration.ephemeral
    sessionConfiguration.httpCookieAcceptPolicy = .never
    sessionConfiguration.httpShouldSetCookies = false
    sessionConfiguration.timeoutIntervalForRequest = 30
    let privateSession = URLSession(configuration: sessionConfiguration)

    // A request that carries the session never reaches the shared disk cache.
    return ImageLoader(apiBaseURL: configuration.apiBaseURL) { request in
      let session =
        request.value(forHTTPHeaderField: "Authorization") == nil
        ? URLSession.shared : privateSession
      return try await ClientVersion.live.send(request, to: configuration.apiBaseURL) {
        try await session.data(for: $0)
      }
    }
  }
}
