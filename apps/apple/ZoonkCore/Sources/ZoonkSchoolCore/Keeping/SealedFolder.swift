import CryptoKit
import Foundation

/// Where `KeptThings` are, each in a file of its own.
public protocol KeptFiles: Sendable {
  func readAll(prefix: String) async throws -> [String: Data]
  func write(_ content: Data, as name: String) async throws
  func delete(_ name: String) async throws
}

/// The one key of a `SealedFolder`, which never leaves this device.
public protocol SealKeyStoring: Sendable {
  /// Made the first time. Throws while the device can't open it, such as before its first unlock.
  func open() throws -> SymmetricKey
}

/// Many things by name that only this app on this device can read. One nobody can open anymore, its
/// key being lost, is deleted.
public actor SealedFolder: KeptFiles {
  private let folder: URL
  private let keys: any SealKeyStoring
  private var opened: SymmetricKey?

  public init(folder: URL, keys: any SealKeyStoring) {
    self.folder = folder
    self.keys = keys
  }

  public func readAll(prefix: String) throws -> [String: Data] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    var all: [String: Data] = [:]

    for name in names where name.hasPrefix(prefix) {
      all[name] = try read(name)
    }

    return all
  }

  /// The whole of `content` or, when the device dies midway, what was there before.
  public func write(_ content: Data, as name: String) throws {
    let sealed = try AES.GCM.seal(content, using: key(), authenticating: Data(name.utf8))
    try makeFolder()
    try sealed.combined?.write(to: file(name), options: .atomic)
  }

  public func delete(_ name: String) throws {
    do {
      try FileManager.default.removeItem(at: file(name))
    } catch CocoaError.fileNoSuchFile {
      // It's gone.
    }
  }

  private func read(_ name: String) throws -> Data? {
    let sealed = try Data(contentsOf: file(name))
    let key = try key()

    // One file can't be passed off as another.
    guard let box = try? AES.GCM.SealedBox(combined: sealed),
      let content = try? AES.GCM.open(box, using: key, authenticating: Data(name.utf8))
    else {
      try delete(name)
      return nil
    }

    return content
  }

  private func key() throws -> SymmetricKey {
    if let opened { return opened }
    let key = try keys.open()
    opened = key
    return key
  }

  private func file(_ name: String) -> URL {
    folder.appending(path: name, directoryHint: .notDirectory)
  }

  private func makeFolder() throws {
    guard !FileManager.default.fileExists(atPath: folder.path) else { return }
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var folder = folder
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try folder.setResourceValues(values)
  }
}
