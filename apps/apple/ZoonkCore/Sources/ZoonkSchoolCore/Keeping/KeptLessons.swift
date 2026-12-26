import Foundation
import Observation
import ZoonkCore

/// What students answered in a lesson and the school doesn't have yet, sealed for its two days. A
/// lesson reads its own as it opens, so all of it is in memory first.
@MainActor
@Observable
public final class KeptLessons {
  private struct Saved: Codable {
    let key: String
    let data: Data
  }

  private static let prefix = "lesson:"

  public private(set) var isLoaded = false

  @ObservationIgnored private let kept: KeptThings
  @ObservationIgnored private var all: [String: Data] = [:]

  public init(kept: KeptThings) {
    self.kept = kept
  }

  /// Reads what an earlier run of the app left, once. Asked again where the device couldn't open it.
  public func load() async {
    guard !isLoaded, let left = try? await kept.read(Saved.self, prefix: Self.prefix),
      // Two pages may have asked at once.
      !isLoaded
    else {
      return
    }

    all = Dictionary(left.map { ($0.key, $0.data) }) { $1 }
    isLoaded = true
  }

  /// A lesson of whoever `owner` is, a `PersonHere.ownerID`.
  public func lessons(of owner: String) -> any LessonKeeping {
    OwnLessons(owner: owner, shelf: self)
  }

  fileprivate func data(_ key: String) -> Data? { all[key] }

  fileprivate func keep(_ data: Data?, as key: String, of owner: String) {
    guard all[key] != data else { return }
    all[key] = data

    if let data {
      kept.keep(
        Saved(key: key, data: data), as: "\(Self.prefix)\(key)", of: owner, isUnsent: true)
    } else {
      kept.forget("\(Self.prefix)\(key)")
    }
  }
}

private struct OwnLessons: LessonKeeping {
  let owner: String
  let shelf: KeptLessons

  func data(forKey key: String) -> Data? { shelf.data("\(owner):\(key)") }

  func keep(_ data: Data?, forKey key: String) {
    shelf.keep(data, as: "\(owner):\(key)", of: owner)
  }
}
