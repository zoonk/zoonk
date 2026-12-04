import SwiftUI

struct PronunciationSentenceView: View {
  let sentence: PronunciationRound.Sentence
  var grade: PronunciationRound.Grade? = nil
  let language: String
  let owner: AnyHashable
  var canListen = true
  var cue: RecordCue? = nil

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

      ListenButtons(sentence: sentence, language: language, owner: owner)
        .disabled(!canListen)

      if let tip = sentence.tip, grade?.isCorrect == false {
        Text(tip)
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

private struct ListenButtons: View {
  @Environment(VoiceServices.self) private var voice
  @State private var pace = Pace.normal

  let sentence: PronunciationRound.Sentence
  let language: String
  let owner: AnyHashable

  private enum Pace {
    case normal
    case slow
  }

  var body: some View {
    let state = voice.player.state(for: owner)

    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 8) {
        button(.normal, state: state) {
          Label {
            Text("Listen", tableName: "Voice", comment: "Plays the word")
          } icon: {
            icon(for: .normal, state: state) { Image(systemName: "speaker.wave.2") }
          }
        }

        button(.slow, state: state) {
          Label {
            Text("Listen slowly", tableName: "Voice", comment: "Plays the word slowly")
          } icon: {
            icon(for: .slow, state: state) { SnailIcon() }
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

  private func button(
    _ value: Pace, state: SpeechPlayer.State, @ViewBuilder label: () -> some View
  ) -> some View {
    Button {
      let isBusy = state == .loading || state == .playing

      if isBusy && pace == value {
        voice.player.stop(owner: owner)
        return
      }

      pace = value
      let audioURL = sentence.audioUrl.flatMap(URL.init(string:))
      let text = sentence.text

      Task {
        await voice.player.play(
          .word(text, recording: audioURL, language: language),
          rate: value == .slow ? SpeechPlayer.slowRate : 1,
          owner: owner,
          fallback: (text, language))
      }
    } label: {
      label()
    }
    .buttonStyle(.outline)
    .controlSize(.small)
  }

  @ViewBuilder
  private func icon(
    for value: Pace, state: SpeechPlayer.State, @ViewBuilder idle: () -> some View
  ) -> some View {
    if pace == value, state == .loading {
      ProgressView()
        .controlSize(.mini)
    } else if pace == value, state == .playing {
      Image(systemName: "stop.fill")
    } else {
      idle()
    }
  }
}
