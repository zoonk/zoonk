import AVFoundation
import Synchronization

/// The device's microphone, for somebody reading aloud.
struct SchoolMicrophone: ReadingMicrophone {
  static var hasOne: Bool {
    AVAudioSession.sharedInstance().isInputAvailable
      || AVAudioApplication.shared.recordPermission == .undetermined
  }

  func isAllowed() async -> Bool { await AVAudioApplication.requestRecordPermission() }

  func listen() async throws -> any VoiceListening {
    let open = OpenMicrophone()

    do {
      try await open.start()
      return open
    } catch {
      open.stop()
      throw error
    }
  }
}

/// It ends by itself when a call takes the microphone or the device changes to another one.
@MainActor
private final class OpenMicrophone: VoiceListening {
  let pieces: AsyncThrowingStream<[Float], any Error>

  private let said: AsyncThrowingStream<[Float], any Error>.Continuation
  private let ear: Ear
  private var engine: AVAudioEngine?
  private var observers: [any NSObjectProtocol] = []
  private var isStopped = false

  init() {
    (pieces, said) = AsyncThrowingStream.makeStream(of: [Float].self, throwing: (any Error).self)
    ear = Ear()
  }

  var level: Float { ear.level }

  func start() async throws {
    try await SharedAudioSession.activate(for: self) {
      try $0.setCategory(.playAndRecord, mode: .default, options: [.allowBluetoothHFP])
    }

    let engine = AVAudioEngine()
    let format = engine.inputNode.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else { throw APIError.unavailable }
    try ear.open(format)
    Self.tap(engine.inputNode, format: format, ear: ear, said: said)
    self.engine = engine
    observe(engine)
    try engine.start()
  }

  func stop() {
    guard !isStopped else { return }
    if let last = close() { said.yield(last) }
    said.finish()
  }

  /// What was left to say is lost, so the reading can't be finished.
  private func fail() {
    guard !isStopped else { return }
    _ = close()
    said.finish(throwing: APIError.unavailable)
  }

  private func close() -> [Float]? {
    isStopped = true
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    engine = nil
    SharedAudioSession.release(for: self)
    return ear.end()
  }

  /// Made outside the main actor, since the audio's own thread calls its block.
  private nonisolated static func tap(
    _ input: AVAudioInputNode, format: AVAudioFormat, ear: Ear,
    said: AsyncThrowingStream<[Float], any Error>.Continuation
  ) {
    input.installTap(onBus: 0, bufferSize: 4096, format: format) { buffer, _ in
      for piece in ear.hear(buffer) { said.yield(piece) }
    }
  }

  private func observe(_ engine: AVAudioEngine) {
    let center = NotificationCenter.default
    observers = [
      center.addObserver(
        forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
      ) { [weak self] _ in
        MainActor.assumeIsolated { self?.fail() }
      },
      center.addObserver(
        forName: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(),
        queue: .main
      ) { [weak self] notification in
        let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        guard type == AVAudioSession.InterruptionType.began.rawValue else { return }
        MainActor.assumeIsolated { self?.fail() }
      },
    ]
  }
}

/// Turns whatever the microphone gives into the one voice we send, and cuts it.
private final class Ear: Sendable {
  private struct State {
    var cutter = VoiceCutter()
    var converter: AVAudioConverter?
  }

  private let state = Mutex(State())

  var level: Float { state.withLock { $0.cutter.level } }

  func open(_ format: AVAudioFormat) throws {
    let opened = state.withLock { state in
      state.converter = Self.voice.flatMap { AVAudioConverter(from: format, to: $0) }
      return state.converter != nil
    }
    guard opened else { throw APIError.unavailable }
  }

  func end() -> [Float]? {
    state.withLock { $0.cutter.end() }
  }

  func hear(_ buffer: AVAudioPCMBuffer) -> [[Float]] {
    let heard = UnsafeHeard(buffer: buffer)

    return state.withLock { state in
      guard let converter = state.converter,
        let samples = Self.convert(heard.buffer, with: converter)
      else {
        return []
      }

      return state.cutter.add(samples)
    }
  }

  private static var voice: AVAudioFormat? {
    AVAudioFormat(
      commonFormat: .pcmFormatFloat32, sampleRate: Double(VoiceCutter.rate), channels: 1,
      interleaved: false)
  }

  private static func convert(_ buffer: AVAudioPCMBuffer, with converter: AVAudioConverter)
    -> [Float]?
  {
    let ratio = converter.outputFormat.sampleRate / buffer.format.sampleRate
    let room = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 32
    guard let output = AVAudioPCMBuffer(pcmFormat: converter.outputFormat, frameCapacity: room)
    else {
      return nil
    }

    let given = Given()
    let heard = UnsafeHeard(buffer: buffer)
    let status = converter.convert(to: output, error: nil) { _, status in
      // One buffer for each call: the converter keeps what it needs of it for the next.
      guard given.isFirst() else {
        status.pointee = .noDataNow
        return nil
      }

      status.pointee = .haveData
      return heard.buffer
    }

    guard status != .error, let samples = output.floatChannelData else { return nil }
    return Array(UnsafeBufferPointer(start: samples[0], count: Int(output.frameLength)))
  }
}

/// A buffer read where it was given, before its block returns.
private struct UnsafeHeard: @unchecked Sendable {
  let buffer: AVAudioPCMBuffer
}

private final class Given: Sendable {
  private let wasGiven = Mutex(false)

  func isFirst() -> Bool {
    wasGiven.withLock { was in
      defer { was = true }
      return !was
    }
  }
}
