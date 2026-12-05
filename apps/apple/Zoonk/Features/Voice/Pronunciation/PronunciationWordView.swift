import SwiftUI

struct PronunciationSentenceView: View {
  let listen: SentenceListen
  var grade: PronunciationRound.Grade? = nil
  var canListen = true
  var cue: RecordCue? = nil

  private var sentence: PronunciationRound.Sentence { listen.sentence }
  private var language: String { listen.language }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 4) {
        SentencePieces(sentence: sentence, grade: grade)
          .typeStyle(.spokenSentence)
          .typesettingLanguage(.init(identifier: language))

        if let romanization = sentence.romanization {
          Text(romanization)
            .foregroundStyle(.mutedForeground)
        }
      }

      if let respelling = sentence.respelling {
        SoundsLikeLine(word: sentence.word, respelling: respelling, language: language)
      }

      ListenButtons(listen: listen)
        .disabled(!canListen)

      if let tip = sentence.tip, grade?.isCorrect == false {
        LessonRichText(tip)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }

      cue
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("The sentence to say", tableName: "Voice"))
  }
}

/// One `Text`, so the marked words wrap with the sentence.
private struct SentencePieces: View {
  @Environment(\.legibilityWeight) private var legibility

  let sentence: PronunciationRound.Sentence
  let grade: PronunciationRound.Grade?

  var body: some View {
    joined(pieces.map(\.text))
      .textRenderer(WordMarks())
      .accessibilityLabel(joined(pieces.map(\.label)))
  }

  private var pieces: [(text: Text, label: Text)] {
    guard let grade else {
      return sentence.pieces.map { piece in
        guard piece.focus else {
          return (Text(verbatim: piece.text), Text(verbatim: piece.text))
        }

        let mark = WordMark(
          fill: Color(.primary).opacity(0.1), line: .solid(Color(.foreground)))
        let text = Text(verbatim: piece.text)
          .typeWeight(.bold, legibility: legibility)
          .customAttribute(mark)

        return (text, Text(verbatim: piece.text))
      }
    }

    return grade.pieces.map { piece in
      guard let word = piece.heardWord else {
        return (Text(verbatim: piece.text), Text(verbatim: piece.text))
      }

      let fill: Color = word.status == .correct ? .success.opacity(0.1) : .destructive.opacity(0.1)
      let text = word.heardText(fill: fill).typeWeight(.bold, legibility: legibility)

      return (text, word.heardLabel)
    }
  }

  private func joined(_ texts: [Text]) -> Text {
    texts.reduce(Text(verbatim: "")) { line, piece in Text("\(line)\(piece)") }
  }
}

extension Components.Schemas.PronunciationGradedPiece {
  fileprivate var heardWord: SpokenHeard.Word? {
    status.map { status in
      SpokenHeard.Word(
        text: text, status: SpokenHeard.Word.Status(rawValue: status.rawValue) ?? .missed,
        heard: heard)
    }
  }
}

enum ListenPace {
  case normal
  case slow
}

/// One sentence's sound for its screen: the buttons under the sentence and the bar's replay are
/// the same clip, so each shows what another started.
struct SentenceListen {
  let sentence: PronunciationRound.Sentence
  let language: String
  /// So leaving the round stops the sentence's sound.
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
    let audioURL = sentence.audioUrl.flatMap(URL.init(string:))
    let text = sentence.text

    Task {
      await player.play(
        .word(text, recording: audioURL, language: language),
        rate: value == .slow ? SpeechPlayer.slowRate : 1,
        owner: owner,
        fallback: (text, language))
    }
  }
}

/// The sentence again from the bar, beside Record, where the thumb already is.
struct SentenceReplayButton: View {
  @Environment(VoiceServices.self) private var voice

  let listen: SentenceListen

  var body: some View {
    Button {
      listen.press(.normal, player: voice.player)
    } label: {
      Label {
        Text("Hear the sentence again", tableName: "Voice")
      } icon: {
        ListenIcon(
          value: .normal, pace: listen.pace.wrappedValue,
          state: voice.player.state(for: listen.owner)
        ) {
          Image(systemName: "speaker.wave.2")
        }
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
  }
}

private struct ListenIcon<Idle: View>: View {
  let value: ListenPace
  let pace: ListenPace
  let state: SpeechPlayer.State
  @ViewBuilder let idle: Idle

  var body: some View {
    if pace == value, state == .loading {
      ProgressView()
        .controlSize(.mini)
    } else if pace == value, state == .playing {
      Image(systemName: "stop.fill")
    } else {
      idle
    }
  }
}

private struct ListenButtons: View {
  @Environment(VoiceServices.self) private var voice

  let listen: SentenceListen

  var body: some View {
    let state = voice.player.state(for: listen.owner)
    let pace = listen.pace.wrappedValue

    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 8) {
        button(.normal) {
          Label {
            Text("Listen", tableName: "Voice", comment: "Plays the word")
          } icon: {
            ListenIcon(value: .normal, pace: pace, state: state) {
              Image(systemName: "speaker.wave.2")
            }
          }
        }

        button(.slow) {
          Label {
            Text("Listen slowly", tableName: "Voice", comment: "Plays the word slowly")
          } icon: {
            ListenIcon(value: .slow, pace: pace, state: state) {
              SnailIcon()
            }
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
