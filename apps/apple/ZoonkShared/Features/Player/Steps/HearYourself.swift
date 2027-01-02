import SwiftUI

/// The learner's voice on a line nobody listened to. It's only ever in memory, while its screen is
/// open, and here rather than in a view so folding or turning the device keeps it.
@MainActor
@Observable
final class OwnTake {
  private(set) var recording: VoiceRecording?
  @ObservationIgnored private var isNew = false

  func keep(_ take: VoiceRecording) {
    recording = take
    isNew = true
  }

  func drop() {
    recording = nil
    isNew = false
  }

  /// True once for each take.
  func playsItself() -> Bool {
    defer { isNew = false }
    return isNew
  }
}

/// A line said where nobody could listen. Nothing says whether it was right, since only the
/// learner's own ear judged it.
struct HearYourself: View {
  @Environment(\.lessonAudio) private var audio
  @Environment(SpeechPlayer.self) private var player: SpeechPlayer?
  @Environment(RecordInBar.self) private var bar: RecordInBar?
  @Environment(OwnTake.self) private var own: OwnTake?
  @State private var recorder = VoiceRecorder()

  let line: URL?

  var body: some View {
    Group {
      if recorder.status == .acquiring || recorder.isRecording {
        VStack(alignment: .leading, spacing: 12) {
          RecordCue(recorder: recorder)
          RecordButton(recorder: recorder, onStart: record)
        }
      } else {
        HStack(spacing: 12) {
          if let own, let take = own.recording {
            VStack(alignment: .leading, spacing: 8) {
              // Continue is the screen's one main button.
              TakePlayback(
                take: take, line: line, playsItself: own.playsItself, style: .outline)
            }
          }

          Button(action: record) {
            Image(systemName: "mic")
          }
          .buttonStyle(.outline.icon)
          .controlSize(.large)
          .accessibilityLabel(Text("Say it again", tableName: "Voice"))
        }
      }
    }
    .recordsInBar(
      bar, recorder: recorder, isChecking: false,
      note: recorder.status.startProblem.map(RecordNote.init), start: record
    )
    .onDisappear { recorder.cancel() }
  }

  private func record() {
    player?.stopAny()
    audio.stop()
    Task { await recorder.start { own?.keep($0) } }
  }
}
