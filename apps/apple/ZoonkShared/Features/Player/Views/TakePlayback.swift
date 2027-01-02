import SwiftUI

struct TakePlayback: View {
  let take: VoiceRecording
  /// The same line said well, which plays before a take that plays by itself.
  var line: URL? = nil
  var playsItself: @MainActor () -> Bool = { false }
  var style: ZoonkButtonStyle = .mainAction
  @Environment(\.lessonAudio) private var audio
  @State private var playback: Task<Void, Never>?
  @State private var playing = false
  @State private var started: Date?
  @State private var failed = false

  var body: some View {
    let seconds = (take.durationMs + 999) / 1000
    HStack(spacing: 12) {
      RecordingButton(loading: false, playing: playing, retries: failed, style: style) {
        if playing {
          audio.stop()
          return
        }
        play()
      } label: {
        if playing {
          Text("Stop", tableName: "Player")
        } else if failed {
          Text("Try again", tableName: "Player")
        } else {
          Text("Play the recording", tableName: "Practice")
        }
      }
      .accessibilityValue(Text(verbatim: PlanDate.clock(seconds: seconds)))
      TimelineView(.animation(minimumInterval: 0.1, paused: started == nil)) { clock in
        let elapsed = started.map { clock.date.timeIntervalSince($0) } ?? 0
        RecordingTimeline(
          seconds: seconds, share: min(1, max(0, elapsed * 1000 / Double(max(1, take.durationMs)))))
      }
    }
    .onChange(of: take.attemptId, initial: true) {
      if playsItself() { play(after: line) }
    }
    .onDisappear {
      playback?.cancel()
      audio.stop()
    }
    if failed { Text("Something went wrong. Try again.", tableName: "Player") }
  }

  private func play(after line: URL? = nil) {
    failed = false
    playing = true
    playback = Task {
      defer {
        playing = false
        started = nil
      }

      if let line, await audio.play(line) == .stopped { return }
      guard !Task.isCancelled else { return }
      started = .now

      do {
        try await audio.playTake(take.audio, milliseconds: 0..<take.durationMs)
      } catch is CancellationError {
        return
      } catch {
        failed = true
      }
    }
  }
}
