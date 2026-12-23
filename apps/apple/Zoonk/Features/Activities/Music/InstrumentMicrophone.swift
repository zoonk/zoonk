import AVFoundation
import Observation
import UIKit
import ZoonkCore

/// The device's own microphone, open as it is for an instrument to play into: voice processing
/// removes held notes as if they were noise. Sound is judged as it comes and never kept. It closes
/// by itself when a call takes the microphone or the app is hidden.
@MainActor
@Observable
final class InstrumentMicrophone {
  enum Status: Equatable {
    case closed
    case opening
    case listening
    case failedToStart(MicrophoneProblem)
  }

  private(set) var status = Status.closed

  @ObservationIgnored private var visit: Visit?
  @ObservationIgnored private var engine: AVAudioEngine?
  @ObservationIgnored private var listener: LiveListener?
  @ObservationIgnored private var observers: [any NSObjectProtocol] = []

  /// Holds the audio session for one opening, so an earlier one still ending can't let go of it.
  private final class Visit {
    let onEvents: @MainActor ([ListenerEvent]) -> Void
    let onEnded: @MainActor () -> Void
    var changesSession = false

    init(
      onEvents: @escaping @MainActor ([ListenerEvent]) -> Void,
      onEnded: @escaping @MainActor () -> Void
    ) {
      self.onEvents = onEvents
      self.onEnded = onEnded
    }
  }

  /// Asks for the microphone if it hasn't been allowed yet; questions can be asked once this returns.
  /// `onEnded` runs when the device takes the microphone away, never after `close()`.
  func open(
    onEvents: @escaping @MainActor ([ListenerEvent]) -> Void,
    onEnded: @escaping @MainActor () -> Void
  ) async {
    guard visit == nil else {
      return
    }

    let visit = Visit(onEvents: onEvents, onEnded: onEnded)
    self.visit = visit
    status = .opening

    guard await AVAudioApplication.requestRecordPermission() else {
      fail(visit, .denied)
      return
    }

    guard self.visit === visit else {
      return
    }

    do {
      visit.changesSession = true
      try await SharedAudioSession.activate(for: visit) { try Self.configure($0) }

      guard self.visit === visit else {
        // It was closed before these settings took hold, so they're undone unless it's open again.
        if self.visit == nil { Self.restoreSession() }
        SharedAudioSession.release(for: visit)
        return
      }

      try start(visit)
      status = .listening
    } catch {
      fail(visit, .unavailable)
    }
  }

  func close() {
    guard let visit else {
      return
    }

    letGo(visit)
    status = .closed
  }

  func setTarget(_ target: ListenTarget?) {
    listener?.setTarget(target)
  }

  /// Stops judging while the app itself makes a sound.
  func pause() {
    listener?.pause()
  }

  /// Judges only what starts from here on; a note still ringing doesn't count.
  func resume() {
    listener?.resume()
  }

  /// What sounds now. Not observed: a screen that shows it reads it on a timeline.
  var reading: ListenerReading? { listener?.reading }

  /// When an event's `at` happened, in the clock `MusicAudio` plays by.
  func hostTime(at seconds: Double) -> TimeInterval? {
    listener?.hostTime(at: seconds)
  }

  private nonisolated static func configure(_ session: AVAudioSession) throws {
    // Without the hands-free option, Bluetooth headphones play the app's sounds but never listen.
    try session.setCategory(
      .playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetoothA2DP])
    // The phone's own buzz would sound like a note being struck.
    try? session.setAllowHapticsAndSystemSoundsDuringRecording(false)
    try? session.setPreferredSampleRate(48_000)

    if let own = session.availableInputs?.first(where: { $0.portType == .builtInMic }) {
      try? session.setPreferredInput(own)
    }
  }

  private func start(_ visit: Visit) throws {
    let engine = AVAudioEngine()
    let format = engine.inputNode.outputFormat(forBus: 0)

    guard format.sampleRate > 0, format.channelCount > 0 else {
      throw InstrumentMicrophoneError.noInput
    }

    let listener = LiveListener(sampleRate: format.sampleRate, onEvents: visit.onEvents)
    let sink = Self.sink(to: listener, latency: AVAudioSession.sharedInstance().inputLatency)
    engine.attach(sink)
    engine.connect(engine.inputNode, to: sink, format: format)
    self.engine = engine
    self.listener = listener
    observe(engine, sampleRate: format.sampleRate)
    try engine.start()
  }

  /// Made outside the main actor, since the audio thread calls its block.
  private nonisolated static func sink(
    to listener: LiveListener, latency: TimeInterval
  ) -> AVAudioSinkNode {
    AVAudioSinkNode { timestamp, frameCount, input in
      if let samples = input.pointee.mBuffers.mData {
        listener.capture(
          UnsafeBufferPointer(
            start: samples.assumingMemoryBound(to: Float.self), count: Int(frameCount)),
          at: AVAudioTime.seconds(forHostTime: timestamp.pointee.mHostTime) - latency)
      }

      return noErr
    }
  }

  private func observe(_ engine: AVAudioEngine, sampleRate: Double) {
    let center = NotificationCenter.default

    observers = [
      center.addObserver(
        forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
      ) { [weak self] notification in
        let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        let began = type == AVAudioSession.InterruptionType.began.rawValue
        MainActor.assumeIsolated { if began { self?.end() } }
      },
      center.addObserver(
        forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main
      ) { [weak self] _ in
        MainActor.assumeIsolated { self?.end() }
      },
      center.addObserver(
        forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
      ) { [weak self] _ in
        MainActor.assumeIsolated { self?.end() }
      },
      center.addObserver(
        forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
      ) { [weak self] _ in
        MainActor.assumeIsolated { self?.goOn(at: sampleRate) }
      },
    ]
  }

  /// The system stops the engine when headphones come or go. The set continues when the microphone
  /// still sounds the same.
  private func goOn(at sampleRate: Double) {
    guard let engine, !engine.isRunning else {
      return
    }

    let isSameSound = engine.inputNode.outputFormat(forBus: 0).sampleRate == sampleRate

    if !isSameSound || (try? engine.start()) == nil {
      end()
    }
  }

  private func end() {
    guard let visit else {
      return
    }

    close()
    visit.onEnded()
  }

  private func fail(_ visit: Visit, _ problem: MicrophoneProblem) {
    guard self.visit === visit else {
      return
    }

    letGo(visit)
    status = .failedToStart(problem)
  }

  private func letGo(_ visit: Visit) {
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    listener?.stop()
    listener = nil
    self.visit = nil

    engine?.stop()
    engine = nil

    if visit.changesSession { Self.restoreSession() }
    SharedAudioSession.release(for: visit)
  }

  private static func restoreSession() {
    let session = AVAudioSession.sharedInstance()
    try? session.setMode(.default)
    // The learner's headset is the microphone again for speaking.
    try? session.setPreferredInput(nil)
  }
}

private enum InstrumentMicrophoneError: Error {
  case noInput
}
