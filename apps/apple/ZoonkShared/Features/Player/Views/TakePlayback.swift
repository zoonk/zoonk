import SwiftUI

struct TakePlayback: View {
  let take: VoiceRecording
  @Environment(\.lessonAudio) private var audio
  @State private var started: Date?
  @State private var failed = false

  var body: some View {
    let seconds = (take.durationMs + 999) / 1000
    let playing = started != nil
    HStack(spacing: 12) {
      RecordingButton(loading: false, playing: playing, retries: failed) {
        if playing {
          audio.stop()
          return
        }
        failed = false
        started = .now
        Task {
          defer { started = nil }
          do {
            try await audio.playTake(take.audio, milliseconds: 0..<take.durationMs)
          } catch is CancellationError {
            return
          } catch {
            failed = true
          }
        }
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
      TimelineView(.animation(minimumInterval: 0.1, paused: !playing)) { clock in
        let elapsed = started.map { clock.date.timeIntervalSince($0) } ?? 0
        RecordingTimeline(
          seconds: seconds, share: min(1, max(0, elapsed * 1000 / Double(max(1, take.durationMs)))))
      }
    }
    .onDisappear { audio.stop() }
    if failed { Text("Something went wrong. Try again.", tableName: "Player") }
  }
}
