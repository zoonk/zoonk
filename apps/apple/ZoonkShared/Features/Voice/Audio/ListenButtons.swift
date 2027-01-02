import SwiftUI

enum ListenPace {
  case normal
  case slow

  @MainActor
  var rate: Float { self == .slow ? SpeechPlayer.slowRate : 1 }
}

private struct ListenIcon<Idle: View>: View {
  let isHeard: Bool
  let state: SpeechPlayer.State
  @ViewBuilder let idle: Idle

  var body: some View {
    if isHeard, state == .loading {
      ProgressView()
        .controlSize(.mini)
    } else if isHeard, state == .playing {
      Image(systemName: "stop.fill")
    } else {
      idle
    }
  }
}

/// "Listen" and "Slowly", for the row the screen gives them. `pace` is the one last heard, whose
/// button shows how the sound is doing; the screen says a failure with `SoundFailedNote`.
struct ListenButtons: View {
  let pace: ListenPace?
  let state: SpeechPlayer.State
  let press: (ListenPace) -> Void

  var body: some View {
    Group {
      Button {
        press(.normal)
      } label: {
        Label {
          Text("Listen", tableName: "Voice", comment: "[play-sound] A button that plays a sound")
        } icon: {
          ListenIcon(isHeard: pace == .normal, state: state) {
            Image(systemName: "speaker.wave.2")
          }
        }
      }

      Button {
        press(.slow)
      } label: {
        Label {
          Text("Slowly", tableName: "Player")
        } icon: {
          ListenIcon(isHeard: pace == .slow, state: state) {
            SnailIcon()
          }
        }
      }
    }
    .buttonStyle(.outline)
    .controlSize(.small)
  }
}

/// Why a sound the learner asked for didn't play; its own button is the retry.
struct SoundFailedNote: View {
  let state: SpeechPlayer.State

  var body: some View {
    if case .failed(let limit) = state {
      if let limit {
        HelpLimitNotice(limit: limit)
      } else {
        FailureLine(
          message: LocalizedStringResource(
            "The sound didn’t play. Try again.", table: "Voice",
            comment: "Playing a word's sound failed")
        )
        .typeStyle(.note)
      }
    }
  }
}
