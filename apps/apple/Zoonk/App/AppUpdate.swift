import Foundation
import Observation
import StoreKit
import SwiftUI
import Synchronization

/// Whether this version has to be updated: the API no longer supports it and the App Store has a
/// newer one this device can install. Both are kept, so the app knows as it opens.
@MainActor
@Observable
final class AppUpdate: StoreUpdate {
  #if DEBUG
    nonisolated static let shared = AppUpdate(findsUpdate: debugStoreHasUpdate)
  #else
    nonisolated static let shared = AppUpdate()
  #endif

  /// What the API and the App Store last said about one version of the app.
  struct Kept: Codable, Equatable, Sendable {
    let version: String
    var isRequired = false
    var isInStore = false
  }

  var isNeeded: Bool {
    _ = changes
    return kept.withLock { $0.isNeeded }
  }

  /// What the App Store answered the last time it was asked: a newer version this device can install.
  /// False until it answers, and offline.
  private(set) var isOffered = false

  /// Answers arrive off the main actor, so what shows `isNeeded` hears of a change through this.
  private var changes = 0
  /// Every window: updating ends them all, so one with a lesson open holds the others back too.
  @ObservationIgnored private let windows = NSHashTable<AppRouter>.weakObjects()
  @ObservationIgnored private var asking: Task<Void, Never>?
  /// An unsupported version asks the store once each time the app opens.
  @ObservationIgnored private var hasAskedStore = false
  @ObservationIgnored private let version: String
  @ObservationIgnored private let findsUpdate: @Sendable (_ version: String) async -> Bool?
  @ObservationIgnored private nonisolated let store: UpdateDefaults
  private nonisolated let kept: Mutex<Kept>

  nonisolated init(
    version: String = AppVersion.current, defaults: UserDefaults = .standard,
    findsUpdate: @escaping @Sendable (_ version: String) async -> Bool? = AppStoreVersion.isNewer
  ) {
    let store = UpdateDefaults(defaults: defaults)
    // What was kept for a version the learner has since updated says nothing about this one.
    let last = store.read().flatMap { $0.version == version ? $0 : nil } ?? Kept(version: version)
    self.store = store
    self.version = version
    self.findsUpdate = findsUpdate
    kept = Mutex(last)
  }

  /// The latest answer from the API wins, whatever its status.
  nonisolated func heard(isRequired: Bool) {
    let isNews = change { $0.isRequired = isRequired }

    if isRequired || isNews {
      Task { @MainActor in follow() }
    }
  }

  /// Asked as the app opens or returns to `window`, from what's already kept: whether it shows the
  /// update screen.
  func isDue(opening window: AppRouter) -> Bool {
    windows.add(window)
    hasAskedStore = false
    return isNeeded && !windows.allObjects.contains(where: \.hasOpenWork)
  }

  /// Something was opened in a window while the update screen covered another one.
  func workOpened() {
    for window in windows.allObjects { window.showsUpdate = false }
  }

  /// Asked by the update screen's check and by each screen that offers the update (`UpdateOffer`).
  func askStore() async {
    let current = asking ?? Task { await hearStore() }
    asking = current
    await current.value
  }

  private func hearStore() async {
    let found = await findsUpdate(version)
    isOffered = found == true

    // The store couldn't be reached: what it said before stays.
    if let found { change { $0.isInStore = found } }

    asking = nil
    follow()
  }

  private func follow() {
    changes += 1
    guard kept.withLock({ $0.isRequired }), !hasAskedStore else { return }
    hasAskedStore = true
    Task { await askStore() }
  }

  @discardableResult
  private nonisolated func change(_ update: (inout Kept) -> Void) -> Bool {
    kept.withLock { kept in
      let before = kept
      update(&kept)
      guard kept != before else { return false }
      store.write(kept)
      return true
    }
  }
}

extension AppUpdate.Kept {
  var isNeeded: Bool { isRequired && isInStore }
}

extension EnvironmentValues {
  var appUpdate: AppUpdate {
    get { storeUpdate as? AppUpdate ?? .shared }
    set { storeUpdate = newValue }
  }
}

/// UserDefaults is thread-safe but isn't marked Sendable.
private struct UpdateDefaults: @unchecked Sendable {
  private static let key = "zoonk:update"
  let defaults: UserDefaults

  func read() -> AppUpdate.Kept? {
    defaults.data(forKey: Self.key).flatMap {
      try? JSONDecoder().decode(AppUpdate.Kept.self, from: $0)
    }
  }

  func write(_ kept: AppUpdate.Kept) {
    defaults.set(try? JSONEncoder().encode(kept), forKey: Self.key)
  }
}

enum AppVersion {
  static let current =
    Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""

  /// A Release build on a simulator, where only we run one, to test it before learners get it.
  #if !DEBUG && targetEnvironment(simulator)
    static let isReleaseTest = true
  #else
    static let isReleaseTest = false
  #endif

  /// "2.9.0" comes before "2.10.0", and "2.14" is "2.14.0".
  static func isOrdered(_ first: String, before second: String) -> Bool {
    let parts = [first, second].map { $0.split(separator: ".").map { Int($0) ?? 0 } }

    for index in 0..<max(parts[0].count, parts[1].count) {
      let pair = parts.map { $0.indices.contains(index) ? $0[index] : 0 }
      if pair[0] != pair[1] { return pair[0] < pair[1] }
    }

    return false
  }
}

/// The app's public page in the App Store of the learner's country.
struct AppStoreVersion: Decodable, Equatable, Sendable {
  let version: String
  let minimumOsVersion: String

  func updates(_ installed: String, onSystem system: String) -> Bool {
    AppVersion.isOrdered(installed, before: version)
      && !AppVersion.isOrdered(system, before: minimumOsVersion)
  }

  /// Nil when the store couldn't say. A build from TestFlight or Xcode has nothing to update to.
  static func isNewer(than installed: String) async -> Bool? {
    guard case .verified(let app)? = try? await AppTransaction.shared,
      app.environment == .production, let id = app.appID
    else { return false }

    // The storefront has three letters ("BRA"), and the lookup takes two.
    guard let storefront = await Storefront.current?.countryCode,
      let country = Locale(identifier: "und_\(storefront)").region?.identifier,
      let found = try? await lookup(id: id, country: country)
    else { return nil }

    let system = ProcessInfo.processInfo.operatingSystemVersion
    let systemVersion = "\(system.majorVersion).\(system.minorVersion).\(system.patchVersion)"
    return found.contains { $0.updates(installed, onSystem: systemVersion) }
  }

  private static func lookup(id: UInt64, country: String) async throws -> [AppStoreVersion] {
    let url = URL(string: "https://itunes.apple.com/lookup")!
      .appending(queryItems: [
        URLQueryItem(name: "id", value: String(id)), URLQueryItem(name: "country", value: country),
      ])
    let (data, response) = try await URLSession.shared.data(from: url)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw APIError.unavailable }
    return try JSONDecoder().decode(Lookup.self, from: data).results
  }

  private struct Lookup: Decodable {
    let results: [AppStoreVersion]
  }
}
