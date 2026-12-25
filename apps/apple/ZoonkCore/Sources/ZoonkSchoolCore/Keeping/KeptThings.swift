import Foundation

/// What a device holds for a room with no signal, sealed and two days at most, each for the one
/// person who left it: first names, marks, choices, a student's own day and what they wrote. No health,
/// no notes and no family's words.
///
/// Whatever is asked of it is done in the order it was asked, so what's written of somebody never
/// lands after they were forgotten. A device with no room left goes on from memory.
@MainActor
public final class KeptThings {
  private struct Kept<Value: Codable & Sendable>: Codable, Sendable {
    let owner: String
    let until: Date
    let isUnsent: Bool
    let value: Value
  }

  private struct Label: Decodable {
    let owner: String
    let until: Date
    let isUnsent: Bool
  }

  private static let keptFor: TimeInterval = 2 * 24 * 60 * 60

  private let files: any KeptFiles
  private let now: () -> Date
  private var last: Task<Void, Never>?

  public init(files: any KeptFiles, now: @escaping () -> Date = { Date() }) {
    self.files = files
    self.now = now
  }

  /// `owner` is whose it is: a `PersonHere.ownerID`. A name holds no `/`. `isUnsent` is what they did
  /// and the school doesn't have, which stays for them however they leave.
  public func keep<Value: Codable & Sendable>(
    _ value: Value, as name: String, of owner: String, isUnsent: Bool = false
  ) {
    let kept = Kept(
      owner: owner, until: now().addingTimeInterval(Self.keptFor), isUnsent: isUnsent, value: value)
    next { files in try await files.write(try JSONEncoder().encode(kept), as: name) }
  }

  public func forget(_ name: String) {
    next { files in try await files.delete(name) }
  }

  /// Whoever isn't among `owners` left, so what they only read here goes, and what the school doesn't
  /// have stays.
  public func forgetCopies(exceptOf owners: Set<String>) {
    forget { !owners.contains($0.owner) && !$0.isUnsent }
  }

  /// Someone who never came back reads nothing again, so what they left goes without them.
  public func forgetExpired() {
    let now = now()
    forget { $0.until <= now }
  }

  private func forget(where isOver: @escaping @Sendable (Label) -> Bool) {
    next { files in
      for (name, content) in try await files.readAll(prefix: "") {
        let label = try? JSONDecoder().decode(Label.self, from: content)
        if label.map(isOver) ?? true { try await files.delete(name) }
      }
    }
  }

  /// What's inside its two days, whoever left it. What isn't, or what an older build wrote another
  /// way, is deleted.
  public func read<Value: Codable & Sendable>(
    _ type: Value.Type = Value.self, prefix: String
  ) async throws -> [Value] {
    await last?.value
    let now = now()
    return try await Self.read(type, prefix: prefix, from: files, now: now)
  }

  @concurrent
  private nonisolated static func read<Value: Codable & Sendable>(
    _ type: Value.Type, prefix: String, from files: any KeptFiles, now: Date
  ) async throws -> [Value] {
    var values: [Value] = []

    for (name, content) in try await files.readAll(prefix: prefix) {
      if let kept = try? JSONDecoder().decode(Kept<Value>.self, from: content), kept.until > now {
        values.append(kept.value)
      } else {
        try await files.delete(name)
      }
    }

    return values
  }

  /// Once everything asked before is on the disk.
  public func settle() async {
    await last?.value
  }

  private func next(_ write: @escaping @Sendable (any KeptFiles) async throws -> Void) {
    last = Task { [last, files] in
      await last?.value
      await Self.run(write, on: files)
    }
  }

  @concurrent
  private nonisolated static func run(
    _ write: @Sendable (any KeptFiles) async throws -> Void, on files: any KeptFiles
  ) async {
    try? await write(files)
  }
}
