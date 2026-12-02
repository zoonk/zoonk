import SwiftUI

struct PronunciationWordView: View {
  @Environment(\.self) private var environment

  let listen: WordListen
  var canListen = true

  private var word: PronunciationRound.Word { listen.word }
  private var language: String { listen.language }
  var cue: RecordCue? = nil

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 4) {
        Text(word.word)
          .typeStyle(.heroTitle)
          .typesettingLanguage(.init(identifier: language))

        if let romanization = word.romanization {
          Text(romanization)
            .foregroundStyle(.mutedForeground)
        }

        if let respelling = word.respelling {
          Text(
            "Say it like \(Text(respelling).font(TypeStyle.note.monospaced().weight(.medium).font(in: environment)).foregroundStyle(.primary))",
            tableName: "Voice", comment: "Introduces how to spell the word's sound"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      }

      ListenButtons(listen: listen)
        .disabled(!canListen)

      if let tip = word.tip {
        Text(tip)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }

      cue
    }
    .accessibilityElement(children: .contain)
  }
}

enum ListenPace {
  case normal
  case slow
}

/// One word's sound for its screen: the buttons under the word and the bar's replay are the same
/// clip, so each shows what another started.
struct WordListen {
  let word: PronunciationRound.Word
  let language: String
  /// So leaving the round stops the word's sound.
  let owner: AnyHashable
  let pace: Binding<ListenPace>

  @MainActor
  func press(_ value: ListenPace, player: SpeechPlayer) {
    let state = player.state(for: owner)

    if (state == .loading || state == .playing) && pace.wrappedValue == value {
      player.stop(owner: owner)
      return
    }

    pace.wrappedValue = value
    let audioURL = word.audioUrl.flatMap(URL.init(string:))

    Task {
      await player.play(
        .word(word.word, recording: audioURL, language: language),
        rate: value == .slow ? SpeechPlayer.slowRate : 1,
        owner: owner,
        fallback: (word.word, language))
    }
  }
}

/// The word again from the bar, beside Record, where the thumb already is.
struct WordReplayButton: View {
  @Environment(VoiceServices.self) private var voice

  let listen: WordListen

  var body: some View {
    Button {
      listen.press(.normal, player: voice.player)
    } label: {
      Label {
        Text(
          "Hear the word again", tableName: "Voice",
          comment: "Plays the word under review again, from the bottom bar")
      } icon: {
        ListenIcon(
          value: .normal, pace: listen.pace.wrappedValue,
          state: voice.player.state(for: listen.owner), idle: "speaker.wave.2")
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
  }
}

private struct ListenIcon: View {
  let value: ListenPace
  let pace: ListenPace
  let state: SpeechPlayer.State
  let idle: String

  var body: some View {
    if pace == value, state == .loading {
      ProgressView()
        .controlSize(.mini)
    } else if pace == value, state == .playing {
      Image(systemName: "stop.fill")
    } else {
      Image(systemName: idle)
    }
  }
}

private struct ListenButtons: View {
  @Environment(VoiceServices.self) private var voice

  let listen: WordListen

  var body: some View {
    let state = voice.player.state(for: listen.owner)
    let pace = listen.pace.wrappedValue

    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 8) {
        button(.normal) {
          Label {
            Text("Listen", tableName: "Voice", comment: "Plays the word")
          } icon: {
            ListenIcon(value: .normal, pace: pace, state: state, idle: "speaker.wave.2")
          }
        }

        button(.slow) {
          Label {
            Text("Listen slowly", tableName: "Voice", comment: "Plays the word slowly")
          } icon: {
            ListenIcon(value: .slow, pace: pace, state: state, idle: "tortoise")
          }
        }
      }

      if case .failed(let limit) = state {
        if let limit {
          LimitNotice(limit: limit)
        } else {
          FailureLine(
            message: LocalizedStringResource(
              "The sound didn't play. Try again.", table: "Voice",
              comment: "Playing a word's sound failed")
          )
          .typeStyle(.note)
        }
      }
    }
    .announcesStatus(limit(state)?.words().said)
  }

  private func limit(_ state: SpeechPlayer.State) -> HelpLimit? {
    guard case .failed(let limit) = state else {
      return nil
    }

    return limit
  }

  private func button(_ value: ListenPace, @ViewBuilder label: () -> some View) -> some View {
    Button {
      listen.press(value, player: voice.player)
    } label: {
      label()
    }
    .buttonStyle(.outline)
    .controlSize(.small)
  }
}
