import AVFoundation
import CryptoKit
import Observation

/// Text to say, with how it reads when the screen shows it: one spelling can be said more than one
/// way.
struct SpokenLine: Hashable, Sendable {
  let text: String
  let language: String
  var romanization: String?
}

/// `personal` text is the learner's own words, read in a clip of theirs.
enum SpokenSound: Hashable, Sendable {
  case recording(URL)
  case line(SpokenLine, personal: Bool = false)

  static func text(_ text: String, language: String, personal: Bool = false) -> SpokenSound {
    .line(SpokenLine(text: text, language: language), personal: personal)
  }

  static func word(_ line: SpokenLine, recording: URL?) -> SpokenSound {
    recording.map(SpokenSound.recording) ?? .line(line)
  }
}

/// Where an app's spoken clips come from.
struct SpeechClips: Sendable {
  typealias Clip = (url: URL, checking: Bool)

  /// The session's token, which a personal clip needs; nil while nobody is signed in.
  let token: @MainActor @Sendable () -> String?
  /// Only ever on a learner's tap. A clip still `checking` may be replaced by a new voicing.
  let clip:
    @Sendable (_ line: SpokenLine, _ personal: Bool, _ token: String) async throws -> Clip
}

@MainActor
@Observable
final class SpeechPlayer {
  enum State: Equatable {
    case idle
    case loading
    case playing
    case failed(HelpLimit?)

    var limit: HelpLimit? {
      guard case .failed(let limit) = self else {
        return nil
      }

      return limit
    }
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

  @ObservationIgnored private let source: SpeechClips
  @ObservationIgnored private let files: VoiceFileCache
  @ObservationIgnored private var clips: [ClipKey: Task<SpeechClips.Clip, any Error>] = [:]
  @ObservationIgnored private var clipsSession: String?
  @ObservationIgnored private var takeEngine: AVAudioEngine?
  @ObservationIgnored private var player: AVAudioPlayer?
  @ObservationIgnored private var delegate: PlayerDelegate?
  @ObservationIgnored private var run = 0
  private var current: (owner: AnyHashable, state: State)?

  init(clips: SpeechClips, files: VoiceFileCache) {
    source = clips
    self.files = files
  }

  /// A recording that won't play is read aloud instead when `fallback` text is given. Every sound
  /// plays through Silent mode, as the lesson's effects do; an autoplayed one, which the learner
  /// didn't ask for, plays over their music, and one they asked for pauses it. Returns the clip's
  /// length once it played to its end; nil when it stopped or failed first.
  @discardableResult
  func play(
    _ sound: SpokenSound,
    rate: Float = 1,
    owner: AnyHashable,
    fallback: SpokenLine? = nil,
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
        return await play(.line(fallback), rate: rate, owner: owner, autoplay: autoplay)
      }

      current = (owner, .failed((error as? VoiceRefusal)?.limit))
      releaseSession()
      return nil
    }
  }

  /// Downloads a lesson's recordings ahead, so it goes on speaking where the signal is lost.
  func keep(_ recordings: [URL]) async {
    for url in recordings {
      guard !Task.isCancelled else { return }
      _ = try? await files.file(for: url, token: nil)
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
    case .line(let line, let personal):
      let clip = try await clipURL(ClipKey(line: line, personal: personal))
      // A personal clip is the learner's private file: only the API's own origin gets the session.
      let token = personal ? source.token() : nil
      return try await files.file(for: clip, token: token)
    }
  }

  /// A failure isn't kept, so trying again asks again, and neither is a clip still being checked, so
  /// a replay gets the one that replaced it. Another session never reuses this one's clips.
  private func clipURL(_ key: ClipKey) async throws -> URL {
    guard let owner = source.token() else {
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

    let source = source
    let task = Task {
      try await source.clip(key.line, key.personal, owner)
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
      try AVAudioSession.sharedInstance().setCategory(
        .playback, mode: .spokenAudio, options: .mixWithOthers)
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
  let line: SpokenLine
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
    interruption = SharedAudioSession.onInterruption { [weak self] in self?.finish() }
  }

  func finish(throwing error: (any Error)? = CancellationError()) {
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
  private let prepare: @Sendable (URLRequest) -> URLRequest
  private let heard: @Sendable (URLResponse, URLRequest) -> Void

  /// `prepare` adds what an app sends with every request to its own API, and `heard` reads the answer.
  init(
    apiURL: URL, prepare: @escaping @Sendable (URLRequest) -> URLRequest = { $0 },
    heard: @escaping @Sendable (URLResponse, URLRequest) -> Void = { _, _ in }
  ) {
    self.apiURL = apiURL
    self.prepare = prepare
    self.heard = heard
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

    request = prepare(request)
    let (downloaded, response) = try await session.download(for: request)
    heard(response, request)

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
