import SwiftUI

/// What somebody handed in or sent: only ever in this device's memory, for the session that asked,
/// and gone with it.
@MainActor
final class SchoolFiles {
  private static let memoryLimit = 48 * 1024 * 1024

  private let client: SchoolsClient
  private let sessions: SchoolSessions
  private let folder = FileManager.default.temporaryDirectory.appending(path: "school-files")
  private let images = NSCache<NSString, UIImage>()

  init(client: SchoolsClient, sessions: SchoolSessions) {
    self.client = client
    self.sessions = sessions
    images.totalCostLimit = Self.memoryLimit
    // What was open as the app was closed for good.
    try? FileManager.default.removeItem(at: folder)
  }

  func forgetAll() {
    images.removeAllObjects()
    try? FileManager.default.removeItem(at: folder)
  }

  /// `path` is where it is after `schools/`.
  func data(_ path: String) async throws -> Data {
    guard let session = sessions.authenticatedSession else { throw APIError.unauthorized }

    do {
      let data = try await client.file(path, session)
      guard sessions.authenticatedSession == session else { throw CancellationError() }
      return data
    } catch APIError.unauthorized {
      await sessions.expire(session)
      throw APIError.unauthorized
    }
  }

  func image(_ path: String) async -> UIImage? {
    let key = path as NSString
    if let image = images.object(forKey: key) { return image }

    guard let data = try? await data(path),
      let image = await UIImage(data: data)?.byPreparingForDisplay()
    else {
      return nil
    }

    let pixels = Int(image.size.width * image.scale * image.size.height * image.scale)
    images.setObject(image, forKey: key, cost: pixels * 4)
    return image
  }

  /// A copy for the system's own viewer, which reads only files. Whoever opened it forgets it.
  func document(_ path: String, named name: String) async -> URL? {
    guard let data = try? await data(path) else { return nil }
    let place = folder.appending(path: UUID().uuidString)
    var file = place.appending(path: (name as NSString).lastPathComponent)
    // A family's answer has no name of its own: it's a photo or a PDF.
    if file.pathExtension.isEmpty {
      file.appendPathExtension(data.starts(with: Data("%PDF".utf8)) ? "pdf" : "jpg")
    }

    do {
      try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
      try data.write(to: file, options: .completeFileProtection)
      return file
    } catch {
      return nil
    }
  }

  func forget(_ file: URL) {
    try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
  }
}
