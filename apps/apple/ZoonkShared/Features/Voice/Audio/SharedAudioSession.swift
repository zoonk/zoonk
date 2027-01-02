import AVFoundation

/// Every window shares one audio session, and deactivating it stops all of its audio. It stays
/// active while any player or recorder still uses it, and the last one to let go deactivates it.
@MainActor
enum SharedAudioSession {
  private static var users: Set<ObjectIdentifier> = []

  static var isInUse: Bool { !users.isEmpty }

  static func activate(for user: AnyObject) throws {
    try AVAudioSession.sharedInstance().setActive(true)
    users.insert(ObjectIdentifier(user))
  }

  /// Holds the shared session during activation, which can block while the audio route changes.
  static func activate(
    for user: AnyObject,
    configure: @escaping @Sendable (AVAudioSession) throws -> Void
  ) async throws {
    users.insert(ObjectIdentifier(user))

    do {
      try await Task.detached(priority: .userInitiated) {
        let session = AVAudioSession.sharedInstance()
        try configure(session)
        try session.setActive(true)
      }.value
    } catch {
      release(for: user)
      throw error
    }
  }

  /// Other apps' audio comes back once nobody uses it.
  static func release(for user: AnyObject) {
    guard users.remove(ObjectIdentifier(user)) != nil, users.isEmpty else {
      return
    }

    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  /// `onInterruption`, for as long as a view's task listens.
  static func interruptions() -> AsyncStream<Void> {
    AsyncStream { continuation in
      nonisolated(unsafe) let observer = onInterruption { continuation.yield() }
      continuation.onTermination = { _ in NotificationCenter.default.removeObserver(observer) }
    }
  }

  /// Runs `action` each time a call, Siri or the like takes the audio, until the caller removes the
  /// observer.
  static func onInterruption(
    _ action: @escaping @MainActor () -> Void
  ) -> any NSObjectProtocol {
    NotificationCenter.default.addObserver(
      forName: AVAudioSession.interruptionNotification,
      object: AVAudioSession.sharedInstance(),
      queue: .main
    ) { notification in
      let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt

      guard type == AVAudioSession.InterruptionType.began.rawValue else {
        return
      }

      MainActor.assumeIsolated { action() }
    }
  }
}
