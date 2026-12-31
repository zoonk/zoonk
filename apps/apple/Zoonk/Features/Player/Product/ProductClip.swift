import AVFoundation
import SwiftUI

/// A picture moving: it plays over its still, silent and in a loop, and holds still for whoever asked
/// their device for less motion or no autoplay, until they press Play.
struct ProductClip: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.scenePhase) private var scenePhase
  @State private var loop = ClipLoop()
  /// What the person pressed; nil until they do.
  @State private var wantsMotion: Bool?

  let url: URL
  let isInView: Bool

  private var plays: Bool {
    wantsMotion
      ?? !(reduceMotion || !UIAccessibility.isVideoAutoplayEnabled
      || ProcessInfo.processInfo.isLowPowerModeEnabled)
  }

  private var isPlaying: Bool { plays && isInView && scenePhase == .active }

  var body: some View {
    ClipLayer(player: loop.player)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
      .onChange(of: isPlaying, initial: true) { loop.play(isPlaying, url: url) }
      .onDisappear { loop.play(false, url: url) }
      .preference(
        key: ClipControlKey.self, value: ClipControl(isPlaying: plays) { wantsMotion = $0 })
  }
}

/// The clip's Play and Pause, drawn over the part of the picture that shows: the clip itself can
/// reach past it.
struct ClipControl: Equatable {
  let isPlaying: Bool
  let play: @MainActor (Bool) -> Void

  static func == (lhs: Self, rhs: Self) -> Bool { lhs.isPlaying == rhs.isPlaying }
}

struct ClipControlKey: PreferenceKey {
  static let defaultValue: ClipControl? = nil

  static func reduce(value: inout ClipControl?, nextValue: () -> ClipControl?) {
    value = value ?? nextValue()
  }
}

struct ClipControlButton: View {
  let control: ClipControl

  var body: some View {
    Button {
      control.play(!control.isPlaying)
    } label: {
      Label {
        control.isPlaying
          ? Text("Pause", tableName: "Player", comment: "Stops a short silent video.")
          : Text("Play", tableName: "Player", comment: "[play-clip] Starts a short silent video")
      } icon: {
        Image(systemName: control.isPlaying ? "pause.fill" : "play.fill")
          .contentTransition(.symbolEffect(.replace))
      }
      .labelStyle(.iconOnly)
      .frame(width: 28, height: 28)
    }
    .buttonStyle(.glass)
    .buttonBorderShape(.circle)
    .padding(8)
  }
}

@MainActor
private final class ClipLoop {
  let player = AVQueuePlayer()
  private var looper: AVPlayerLooper?

  init() {
    player.isMuted = true
    player.preventsDisplaySleepDuringVideoPlayback = false
  }

  func play(_ plays: Bool, url: URL) {
    guard plays else {
      player.pause()
      return
    }

    if looper == nil {
      // Even a muted player would stop the person's own music under the default category.
      let audio = AVAudioSession.sharedInstance()
      if audio.category == .soloAmbient {
        try? audio.setCategory(.ambient, options: .mixWithOthers)
      }
      looper = AVPlayerLooper(player: player, templateItem: AVPlayerItem(url: url))
    }

    player.play()
  }
}

/// Clear until the clip's first frame is there, so the still under it never blinks.
private struct ClipLayer: UIViewRepresentable {
  let player: AVPlayer

  func makeUIView(context: Context) -> PlayerView {
    let view = PlayerView()
    view.playerLayer.player = player
    view.playerLayer.videoGravity = .resize
    return view
  }

  func updateUIView(_ view: PlayerView, context: Context) {}

  final class PlayerView: UIView {
    override class var layerClass: AnyClass { AVPlayerLayer.self }
    var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
  }
}
