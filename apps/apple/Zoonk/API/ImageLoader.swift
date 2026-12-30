import ImageIO
import SwiftUI
import UIKit

/// Keeps pictures decoded in memory, so one that shows again appears at once and makes no request.
/// The cache lets them go once they pass about `memoryLimit`, and under memory pressure.
@MainActor
final class ImageLoader {
  typealias Fetch = @Sendable (URLRequest) async throws -> (Data, URLResponse)

  private static let memoryLimit = 64 * 1024 * 1024

  let lessonPictures = NSCache<NSString, LessonPicture>()
  private var preparing: [String: Task<LessonPicture?, Never>] = [:]

  func loadLessonPicture(_ address: String) async {
    let key = address as NSString
    guard lessonPictures.object(forKey: key) == nil, let url = URL(string: address),
      let original = await image(for: url, token: nil)
    else { return }
    let task = preparing[address] ?? Task.detached { LessonPicture(original) }
    preparing[address] = task
    if let picture = await task.value {
      lessonPictures.setObject(picture, forKey: key, cost: original.decodedBytes * 2)
    }
    preparing[address] = nil
  }

  private let fetch: Fetch
  private let filesURL: URL
  private let cache = NSCache<NSString, UIImage>()
  private var inFlight: [String: Task<UIImage?, Never>] = [:]
  private var sessions = 0

  init(apiBaseURL: URL, fetch: @escaping Fetch) {
    self.fetch = fetch
    filesURL = apiBaseURL.appending(path: "v1/files")
    cache.totalCostLimit = Self.memoryLimit
    lessonPictures.totalCostLimit = Self.memoryLimit / 4
  }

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

  /// The session is only ever sent to the API's own origin, never to a public image host.
  nonisolated func requiresSession(_ url: URL) -> Bool {
    url.scheme == filesURL.scheme
      && url.host() == filesURL.host()
      && url.port == filesURL.port
      && url.path().hasPrefix(filesURL.path() + "/")
  }

  /// Nil until the picture is loaded, or for a private picture without that session.
  func cachedImage(for url: URL, token: String?, maxPixelSize: Int? = nil) -> UIImage? {
    key(url, token: token, maxPixelSize: maxPixelSize).flatMap {
      cache.object(forKey: $0 as NSString)
    }
  }

  /// `maxPixelSize` decodes a picture much larger than its place only as large as it's shown.
  func image(for url: URL, token: String?, maxPixelSize: Int? = nil) async -> UIImage? {
    guard let key = key(url, token: token, maxPixelSize: maxPixelSize) else {
      return nil
    }

    if let image = cache.object(forKey: key as NSString) {
      return image
    }

    if let task = inFlight[key] {
      return await task.value
    }

    var request = URLRequest(url: url)

    if requiresSession(url), let token {
      request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    }

    let task = Task { [fetch] in
      await Self.download(request, maxPixelSize: maxPixelSize, fetch: fetch)
    }
    inFlight[key] = task
    let session = sessions
    let image = await task.value

    guard session == sessions else {
      return image
    }

    inFlight[key] = nil

    if let image {
      cache.setObject(image, forKey: key as NSString, cost: image.decodedBytes)
    }

    return image
  }

  /// Leaves none of a session's pictures on the device. What someone hides on their own page has a
  /// public address, so it's kept as any public picture until their session ends.
  func forgetPictures() {
    sessions += 1
    inFlight = [:]
    cache.removeAllObjects()
    URLCache.shared.removeAllCachedResponses()
  }

  /// What the picture is kept under: a private picture's key holds its session, so another session
  /// never reuses it; nil for a private picture without one.
  nonisolated func key(_ url: URL, token: String?, maxPixelSize: Int? = nil) -> String? {
    let picture = maxPixelSize.map { "\(url.absoluteString) \($0)" } ?? url.absoluteString

    guard requiresSession(url) else {
      return picture
    }

    return token.map { "\($0) \(picture)" }
  }

  @concurrent
  private nonisolated static func download(
    _ request: URLRequest, maxPixelSize: Int?, fetch: Fetch
  ) async -> UIImage? {
    guard
      let (data, response) = try? await fetch(request),
      (response as? HTTPURLResponse)?.statusCode == 200
    else {
      return nil
    }

    if let maxPixelSize {
      return thumbnail(data, maxPixelSize: maxPixelSize)
    }

    guard let image = UIImage(data: data) else {
      return nil
    }

    return await image.byPreparingForDisplay() ?? image
  }

  /// Decodes only the pixels it keeps, never the full picture.
  private nonisolated static func thumbnail(_ data: Data, maxPixelSize: Int) -> UIImage? {
    let options = [kCGImageSourceShouldCache: false] as CFDictionary

    guard let source = CGImageSourceCreateWithData(data as CFData, options),
      let image = CGImageSourceCreateThumbnailAtIndex(
        source, 0,
        [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceShouldCacheImmediately: true,
          kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
        ] as CFDictionary)
    else {
      return nil
    }

    return UIImage(cgImage: image)
  }
}

extension UIImage {
  fileprivate var decodedBytes: Int {
    cgImage.map { $0.bytesPerRow * $0.height } ?? 0
  }
}

extension EnvironmentValues {
  @Entry var imageLoader: ImageLoader?
}
