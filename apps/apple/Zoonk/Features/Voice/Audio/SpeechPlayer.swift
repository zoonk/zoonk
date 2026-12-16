import AVFoundation
import CryptoKit
import Observation

/// `personal` text is the learner's own words, read in a clip of theirs.
enum SpokenSound: Hashable, Sendable {
  case recording(URL)
  case text(String, language: String, personal: Bool = false)

  static func word(_ text: String, recording: URL?, language: String) -> SpokenSound {
    recording.map(SpokenSound.recording) ?? .text(text, language: language)
  }
}

/// Text without a recording is voiced only on the learner's tap, once per session however often it
/// plays.
@MainActor
@Observable
final class SpeechPlayer {
  enum State: Equatable {
    case idle
    case loading
    case playing
    case failed(HelpLimit?)
  }

  /// Slow enough to hear each sound, close enough to real speech to still sound like the word.
  static let slowRate: Float = 0.7

  /// Other screens' sounds read as idle.
  func state(for owner: AnyHashable) -> State {
    current?.owner == owner ? current?.state ?? .idle : .idle
  }

  /// How far the owner's sound has played and how long it is, while it plays, in the clip's own
  /// time. Not observed: a screen that shows it reads it on a timeline.
  func playback(for owner: AnyHashable) -> (elapsed: TimeInterval, length: TimeInterval)? {
    guard current?.owner == owner, current?.state == .playing, let player else {
      return nil
    }

    return (player.currentTime, player.duration)
  }

  @ObservationIgnored private let api: VoiceAPI
  @ObservationIgnored private let session: SessionStore
  @ObservationIgnored private let files: VoiceFileCache
  @ObservationIgnored private var clips: [ClipKey: Task<(url: URL, checking: Bool), any Error>] =
    [:]
  @ObservationIgnored private var clipsSession: AuthenticatedSession?
  @ObservationIgnored private var takeEngine: AVAudioEngine?
  @ObservationIgnored private var player: AVAudioPlayer?
  @ObservationIgnored private var delegate: PlayerDelegate?
  @ObservationIgnored private var run = 0
  private var current: (owner: AnyHashable, state: State)?

  init(api: VoiceAPI, session: SessionStore, files: VoiceFileCache) {
    self.api = api
    self.session = session
    self.files = files
  }

  /// A recording that won't play is read aloud instead when `fallback` text is given. An autoplayed
  /// sound, which the learner didn't ask for, is muted by Silent mode and plays over their music; a
  /// sound they asked for plays through Silent mode and pauses their music. Returns the clip's
  /// length once it played to its end; nil when it stopped or failed first.
  @discardableResult
  func play(
    _ sound: SpokenSound,
    rate: Float = 1,
    owner: AnyHashable,
    fallback: (text: String, language: String)? = nil,
    autoplay: Bool = false
  ) async -> TimeInterval? {
    stopCurrent()
    run += 1
    let mine = run
    current = (owner, .loading)

    do {
      let file = try await file(for: sound)

      guard run == mine else {
        return nil
      }

      let length = try await playFile(file, rate: rate, autoplay: autoplay, run: mine)

      if run == mine {
        current = nil
        releaseSession()
      }

      return length
    } catch is CancellationError {
      if run == mine {
        current = nil
        releaseSession()
      }

      return nil
    } catch {
      guard run == mine else {
        return nil
      }

      if case .recording = sound, let fallback {
        return await play(
          .text(fallback.text, language: fallback.language), rate: rate, owner: owner,
          autoplay: autoplay)
      }

      current = (owner, .failed((error as? VoiceRefusal)?.limit))
      releaseSession()
      return nil
    }
  }

  func playTake(_ data: Data, milliseconds: Range<Int>, owner: AnyHashable) async throws {
    stopCurrent()
    let mine = run
    current = (owner, .loading)
    defer {
      if mine == run {
        takeEngine?.stop()
        takeEngine = nil
        delegate = nil
        current = nil
        releaseSession()
      }
    }

    guard let buffer = SpokenWordClip.decode(data, milliseconds: milliseconds) else {
      throw APIError.unavailable
    }
    try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    try SharedAudioSession.activate(for: self)
    let engine = AVAudioEngine()
    let node = AVAudioPlayerNode()
    engine.attach(node)
    engine.connect(node, to: engine.mainMixerNode, format: buffer.format)
    takeEngine = engine
    try engine.start()
    try await withCheckedThrowingContinuation {
      (continuation: CheckedContinuation<Void, any Error>) in
      let delegate = PlayerDelegate(continuation: continuation)
      self.delegate = delegate
      node.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { _ in
        Task { @MainActor in delegate.finish(throwing: nil) }
      }
      node.play()
      current = (owner, .playing)
    }
    guard mine == run else { throw CancellationError() }
  }

  /// Another screen's sound keeps playing.
  func stop(owner: AnyHashable) {
    guard current?.owner == owner else {
      return
    }

    stopAny()
  }

  func stopAny() {
    guard current != nil else {
      return
    }

    stopCurrent()
    current = nil
    releaseSession()
  }

  private func releaseSession() {
    SharedAudioSession.release(for: self)
  }

  private func stopCurrent() {
    run += 1
    takeEngine?.stop()
    takeEngine = nil
    player?.stop()
    player = nil
    delegate?.finish()
    delegate = nil
  }

  private func file(for sound: SpokenSound) async throws -> URL {
    switch sound {
    case .recording(let url):
      return try await files.file(for: url, token: nil)
    case .text(let text, let language, let personal):
      let clip = try await clipURL(ClipKey(text: text, language: language, personal: personal))
      // A personal clip is the learner's private file: only the API's own origin gets the session.
      let token = personal ? session.authenticatedSession?.bearerToken : nil
      return try await files.file(for: clip, token: token)
    }
  }

  /// A failure isn't kept, so trying again asks again, and neither is a clip still being checked, so
  /// a replay gets the one that replaced it. Another session never reuses this one's clips.
  private func clipURL(_ key: ClipKey) async throws -> URL {
    guard let owner = session.authenticatedSession else {
      throw APIError.unauthorized
    }

    if clipsSession != owner {
      for task in clips.values {
        task.cancel()
      }

      clips = [:]
      clipsSession = owner
    }

    if let task = clips[key] {
      return try await task.value.url
    }

    let api = api
    let task = Task {
      try await api.speechClip(
        text: key.text, language: key.language, personal: key.personal, token: owner.bearerToken)
    }

    clips[key] = task

    do {
      let clip = try await task.value

      if clip.checking, clipsSession == owner, clips[key] == task {
        clips[key] = nil
      }

      return clip.url
    } catch {
      if clipsSession == owner {
        clips[key] = nil
      }

      throw error
    }
  }

  /// Returns the clip's length once it played to its end.
  private func playFile(_ file: URL, rate: Float, autoplay: Bool, run mine: Int) async throws
    -> TimeInterval
  {
    if autoplay {
      try AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
    } else {
      try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    }

    try SharedAudioSession.activate(for: self)
    let player = try AVAudioPlayer(contentsOf: file)
    player.enableRate = true
    player.rate = rate

    defer {
      if run == mine {
        self.player = nil
        self.delegate = nil
      }
    }

    try await withCheckedThrowingContinuation {
      (continuation: CheckedContinuation<Void, any Error>) in
      let delegate = PlayerDelegate(continuation: continuation)
      player.delegate = delegate
      self.player = player
      self.delegate = delegate

      guard player.play() else {
        delegate.finish(throwing: APIError.unavailable)
        return
      }

      current = (current?.owner ?? AnyHashable(0), .playing)
    }

    return player.duration
  }
}

private struct ClipKey: Hashable {
  let text: String
  let language: String
  let personal: Bool
}

/// `AVAudioPlayer` reports its end to an `NSObject` delegate, but never an interruption (a call,
/// Siri, the app suspended), which ends the clip as a stop does; the continuation resumes once.
@MainActor
private final class PlayerDelegate: NSObject, AVAudioPlayerDelegate {
  private var continuation: CheckedContinuation<Void, any Error>?
  private var interruption: (any NSObjectProtocol)?

  init(continuation: CheckedContinuation<Void, any Error>) {
    self.continuation = continuation
    super.init()
    interruption = NotificationCenter.default.addObserver(
      forName: AVAudioSession.interruptionNotification,
      object: AVAudioSession.sharedInstance(),
      queue: .main
    ) { [weak self] notification in
      let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt

      guard type == AVAudioSession.InterruptionType.began.rawValue else {
        return
      }

      MainActor.assumeIsolated {
        self?.finish()
      }
    }
  }

  func finish() {
    finish(throwing: CancellationError())
  }

  func finish(throwing error: (any Error)? = nil) {
    guard let continuation else {
      return
    }

    self.continuation = nil

    if let interruption {
      NotificationCenter.default.removeObserver(interruption)
    }

    interruption = nil

    if let error {
      continuation.resume(throwing: error)
    } else {
      continuation.resume()
    }
  }

  nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
    Task { @MainActor in self.finish(throwing: flag ? nil : APIError.unavailable) }
  }

  nonisolated func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: (any Error)?) {
    Task { @MainActor in self.finish(throwing: APIError.unavailable) }
  }
}

/// The system may clear the caches folder when space runs low; a missing file downloads again.
struct VoiceFileCache: Sendable {
  private let apiURL: URL
  private let directory: URL
  private let session: URLSession

  init(apiURL: URL) {
    self.apiURL = apiURL
    directory = URL.cachesDirectory.appending(path: "VoiceClips", directoryHint: .isDirectory)
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieAcceptPolicy = .never
    configuration.httpShouldSetCookies = false
    configuration.timeoutIntervalForRequest = 30
    session = URLSession(configuration: configuration)
  }

  func file(for url: URL, token: String?) async throws -> URL {
    if url.isFileURL {
      return url
    }

    let name = SHA256.hash(data: Data(url.absoluteString.utf8))
      .map { String(format: "%02x", $0) }.joined()
    let file = directory.appending(
      path: name + "." + (url.pathExtension.isEmpty ? "mp3" : url.pathExtension))

    if FileManager.default.fileExists(atPath: file.path()) {
      return file
    }

    var request = URLRequest(url: url)

    // The session only ever goes to the API's own origin, never to a public file host.
    if let token, url.scheme == apiURL.scheme, url.host() == apiURL.host(), url.port == apiURL.port
    {
      request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    }

    let (downloaded, response) = try await session.download(for: request)

    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      try? FileManager.default.removeItem(at: downloaded)
      throw APIError.unavailable
    }

    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try? FileManager.default.removeItem(at: file)
    try FileManager.default.moveItem(at: downloaded, to: file)
    return file
  }
}
