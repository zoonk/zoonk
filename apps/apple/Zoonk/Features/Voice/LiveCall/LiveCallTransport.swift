import AVFoundation
import Foundation
import WebRTC

@MainActor
protocol LiveCallTransport: AnyObject {
  var onEvent: ((LiveCallEvent) -> Void)? { get set }
  var onLost: (() -> Void)? { get set }
  func makeOffer() async throws -> String
  func accept(_ answer: LiveCallAnswer) async throws
  /// Has the character say something now, whatever the learner does.
  func say(_ text: String)
  /// What the learner typed, which the character answers aloud.
  func reply(_ text: String)
  /// Makes the character's answer to the learner's next words its last.
  func lastReply(_ text: String)
  /// An exam's timed instruction. False when the connection no longer takes it.
  func instruct(_ text: String) -> Bool
  func setMuted(_ muted: Bool)
  /// Whether the learner's microphone heard speech since the last time it was asked.
  func hearsSpeech() async -> Bool
  /// Stops both sides' audio at once and ends the call.
  func close()
}

/// GPT-Live talks on the data channel the app offers. Google opens one of its own with the same
/// label, which then carries every event and takes the app's messages. The peer is created per call
/// and released when it closes.
@MainActor
final class WebRTCLiveCallTransport: LiveCallTransport {
  var onEvent: ((LiveCallEvent) -> Void)?
  var onLost: (() -> Void)?

  private static let factory: RTCPeerConnectionFactory = {
    RTCInitializeSSL()
    return RTCPeerConnectionFactory()
  }()

  fileprivate nonisolated static let eventsChannel = "events"
  private static let tick = Duration.milliseconds(250)
  /// A disconnected peer gets this long to come back before the call counts as lost.
  private static let disconnectGrace = Duration.seconds(5)
  /// The microphone's level (linear RMS after echo cancellation) that counts as speech: above a
  /// quiet room, below a soft voice.
  private static let speechLevel = 0.02

  private var connection: RTCPeerConnection?
  private var channel: RTCDataChannel?
  private var audioTrack: RTCAudioTrack?
  private var bridge: PeerBridge?
  private var gathered: CheckedContinuation<Void, Never>?
  private var disconnectTimer: Task<Void, Never>?
  private var ticking: Task<Void, Never>?
  private var isClosed = false
  private var heard = MicrophoneEnergy()
  private var wire: (any LiveCallWire)?

  init() {
    configureAudioSession()
  }

  func makeOffer() async throws -> String {
    let configuration = RTCConfiguration()
    configuration.sdpSemantics = .unifiedPlan
    configuration.continualGatheringPolicy = .gatherOnce
    let constraints = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
    let bridge = PeerBridge(owner: self)

    guard
      let connection = Self.factory.peerConnection(
        with: configuration, constraints: constraints, delegate: bridge)
    else {
      throw APIError.unavailable
    }

    self.bridge = bridge
    self.connection = connection

    let source = Self.factory.audioSource(with: constraints)
    let track = Self.factory.audioTrack(with: source, trackId: "learner")
    connection.add(track, streamIds: ["call"])
    audioTrack = track

    channel = connection.dataChannel(
      forLabel: Self.eventsChannel, configuration: RTCDataChannelConfiguration())
    channel?.delegate = bridge

    let offer = try await connection.offer(for: constraints)
    try await connection.setLocalDescription(offer)

    // `close()` may have run while WebRTC worked: a wait it can't end anymore would never resume.
    if !isClosed, connection.iceGatheringState != .complete {
      await withCheckedContinuation { gathered = $0 }
    }

    guard !isClosed, let sdp = connection.localDescription?.sdp else {
      throw CancellationError()
    }

    return sdp
  }

  func accept(_ answer: LiveCallAnswer) async throws {
    guard let connection, !isClosed else {
      throw CancellationError()
    }

    // The model speaks only once the app has its answer, so the wire is there before its first
    // message.
    wire = try answer.makeWire()
    startTicking()
    try await connection.setRemoteDescription(RTCSessionDescription(type: .answer, sdp: answer.sdp))
  }

  func say(_ text: String) {
    if let message = wire?.say(text) {
      send(message)
    }
  }

  func reply(_ text: String) {
    if let step = wire?.reply(text) {
      run(step)
    }
  }

  func lastReply(_ text: String) {
    if let step = wire?.lastReply(text) {
      run(step)
    }
  }

  func instruct(_ text: String) -> Bool {
    wire.map { send($0.instruct(text)) } ?? false
  }

  func setMuted(_ muted: Bool) {
    audioTrack?.isEnabled = !muted
  }

  func hearsSpeech() async -> Bool {
    guard let connection, !isClosed else {
      return false
    }

    let now = await withCheckedContinuation { continuation in
      // WebRTC answers on its own thread.
      connection.statistics { @Sendable report in
        continuation.resume(returning: MicrophoneEnergy(report))
      }
    }

    defer { heard = now }
    return now.level(since: heard) >= Self.speechLevel
  }

  func close() {
    guard !isClosed else {
      return
    }

    isClosed = true
    disconnectTimer?.cancel()
    ticking?.cancel()
    gathered?.resume()
    gathered = nil
    channel?.delegate = nil
    channel?.close()
    connection?.close()
    channel = nil
    connection = nil
    audioTrack = nil
    bridge = nil
    wire = nil
    onEvent = nil
    onLost = nil
  }

  fileprivate func iceGatheringChanged(_ state: RTCIceGatheringState) {
    if state == .complete {
      gathered?.resume()
      gathered = nil
    }
  }

  fileprivate func connectionChanged(_ state: RTCPeerConnectionState) {
    switch state {
    case .connected:
      disconnectTimer?.cancel()
    case .disconnected:
      disconnectTimer?.cancel()
      disconnectTimer = Task { [weak self] in
        try? await Task.sleep(for: Self.disconnectGrace)

        guard !Task.isCancelled, self?.connection?.connectionState == .disconnected else {
          return
        }

        self?.lose()
      }
    case .failed, .closed:
      lose()
    default:
      break
    }
  }

  fileprivate func channelOpened(_ opened: RTCDataChannel) {
    if !isClosed {
      channel = opened
    }
  }

  /// Only the latest open channel is the call's: once Google opened its own, the offered one may
  /// close.
  fileprivate func channelClosed(_ closed: RTCDataChannel) {
    if channel === closed {
      lose()
    }
  }

  fileprivate func received(_ message: Data) {
    if let step = wire?.read(message, at: Date.now.milliseconds) {
      run(step)
    }
  }

  private func startTicking() {
    ticking = Task { [weak self] in
      while true {
        try? await Task.sleep(for: Self.tick)

        guard !Task.isCancelled, let self else {
          return
        }

        if let step = self.wire?.tick(at: Date.now.milliseconds) {
          self.run(step)
        }
      }
    }
  }

  /// Closing drops `onEvent`, so a call that ends on one of these events hears none after it.
  private func run(_ step: LiveCallWireStep) {
    for reply in step.replies {
      send(reply)
    }

    for event in step.events {
      onEvent?(event)
    }
  }

  /// False when the connection no longer takes it, as when it was just lost.
  @discardableResult
  private func send(_ message: Data) -> Bool {
    guard let channel, channel.readyState == .open else {
      return false
    }

    return channel.sendData(RTCDataBuffer(data: message, isBinary: false))
  }

  private func lose() {
    guard !isClosed else {
      return
    }

    onLost?()
  }

  private func configureAudioSession() {
    let configuration = RTCAudioSessionConfiguration.webRTC()
    configuration.category = AVAudioSession.Category.playAndRecord.rawValue
    configuration.mode = AVAudioSession.Mode.voiceChat.rawValue
    configuration.categoryOptions = [.defaultToSpeaker, .allowBluetoothHFP]
    RTCAudioSessionConfiguration.setWebRTC(configuration)
  }
}

/// The microphone's totals in WebRTC's `media-source` statistics, whose difference gives the level
/// between two readings.
private struct MicrophoneEnergy: Sendable {
  var energy = 0.0
  var duration = 0.0

  init() {}

  init(_ report: RTCStatisticsReport) {
    let source = report.statistics.values.first {
      $0.type == "media-source" && $0.values["kind"] as? String == "audio"
    }
    energy = (source?.values["totalAudioEnergy"] as? NSNumber)?.doubleValue ?? 0
    duration = (source?.values["totalSamplesDuration"] as? NSNumber)?.doubleValue ?? 0
  }

  func level(since earlier: MicrophoneEnergy) -> Double {
    let samples = duration - earlier.duration

    guard samples > 0 else {
      return 0
    }

    return ((energy - earlier.energy) / samples).squareRoot()
  }
}

/// WebRTC calls its delegates on its own threads; this forwards each event to the main actor.
private final class PeerBridge: NSObject, RTCPeerConnectionDelegate, RTCDataChannelDelegate,
  @unchecked Sendable
{
  private weak var owner: WebRTCLiveCallTransport?

  init(owner: WebRTCLiveCallTransport) {
    self.owner = owner
  }

  func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceGatheringState)
  {
    Task { @MainActor [owner] in owner?.iceGatheringChanged(newState) }
  }

  func peerConnection(
    _ peerConnection: RTCPeerConnection, didChange newState: RTCPeerConnectionState
  ) {
    Task { @MainActor [owner] in owner?.connectionChanged(newState) }
  }

  func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {
    guard dataChannel.label == WebRTCLiveCallTransport.eventsChannel else {
      return
    }

    // Before this returns: an event that comes while nobody listens is lost.
    dataChannel.delegate = self
    nonisolated(unsafe) let opened = dataChannel
    Task { @MainActor [owner] in owner?.channelOpened(opened) }
  }

  func dataChannelDidChangeState(_ dataChannel: RTCDataChannel) {
    guard dataChannel.readyState == .closed else {
      return
    }

    nonisolated(unsafe) let closed = dataChannel
    Task { @MainActor [owner] in owner?.channelClosed(closed) }
  }

  func dataChannel(_ dataChannel: RTCDataChannel, didReceiveMessageWith buffer: RTCDataBuffer) {
    let data = buffer.data
    Task { @MainActor [owner] in owner?.received(data) }
  }

  // The call doesn't use these: one audio track each way, ICE gathered before the offer is sent.
  func peerConnection(
    _ peerConnection: RTCPeerConnection, didChange stateChanged: RTCSignalingState
  ) {}
  func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
  func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
  func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {}
  func peerConnection(
    _ peerConnection: RTCPeerConnection, didChange newState: RTCIceConnectionState
  ) {}
  func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {
  }
  func peerConnection(
    _ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]
  ) {}
}
