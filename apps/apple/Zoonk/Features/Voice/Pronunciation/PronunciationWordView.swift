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

      SentenceListenButtons(listen: listen)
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
    let line = SpokenLine(
      text: sentence.text, language: language, romanization: sentence.romanization)

    Task {
      await player.play(
        .word(line, recording: audioURL),
        rate: value.rate,
        owner: owner,
        fallback: line)
    }
  }
}

private struct SentenceListenButtons: View {
  @Environment(VoiceServices.self) private var voice

  let listen: SentenceListen

  var body: some View {
    let state = voice.player.state(for: listen.owner)

    VStack(alignment: .leading, spacing: 8) {
      ButtonRow(spacing: 8, wraps: true) {
        ListenButtons(pace: listen.pace.wrappedValue, state: state) {
          listen.press($0, player: voice.player)
        }
      }

      SoundFailedNote(state: state)
    }
    .announcesStatus(state.limit?.words().said)
  }
}
