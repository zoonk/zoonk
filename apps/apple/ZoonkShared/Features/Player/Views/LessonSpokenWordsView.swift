import SwiftUI

struct LessonSpokenWordsView: View {
  @Environment(\.lessonAudio) private var audio
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.helpLimitWords) private var limitWords
  @State private var playback = SpokenWordPlayback()
  @State private var selected = 0

  let heard: SpokenHeard
  let language: String
  let line: String
  /// Whether the learner still reads the line by its sound.
  var needsSound = false
  var transcript: String?
  var take: Data?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HeardTranscript(
        heard: heard, needsSound: needsSound, transcript: transcript, missedLine: line)

      if heard.wordsToPractice.count > 1 || heard.wordsToPractice.first.map(canCompare) == true {
        FlowLayout(spacing: 6) {
          ForEach(Array(heard.wordsToPractice.enumerated()), id: \.offset) { index, word in
            Button {
              select(index)
            } label: {
              VStack(alignment: .leading, spacing: 0) {
                Text(verbatim: word.text)
                if let romanization = word.romanization {
                  Text(verbatim: romanization)
                    .typeStyle(.body)
                    .foregroundStyle(.mutedForeground)
                }
              }
              .padding(.horizontal, 4)
              .background(
                .destructive.opacity(index == selected ? 0.2 : 0.1),
                in: .rect(cornerRadius: Radius.sm)
              )
              .overlay {
                if index == selected, contrast == .increased {
                  RoundedRectangle(cornerRadius: Radius.sm).strokeBorder(
                    .destructive, lineWidth: 2)
                }
              }
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(index == selected ? .isSelected : [])
          }
        }
        .typeStyle(.section.weight(.regular))
      }

      if heard.wordsToPractice.indices.contains(selected) {
        practice(heard.wordsToPractice[selected])
      }
    }
    .onChange(of: take) { playback.leave(audio) }
    .onDisappear { playback.leave(audio) }
  }

  private func practice(_ word: SpokenHeard.PracticeWord) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      ViewThatFits(in: .horizontal) {
        HStack {
          name(word)
          Spacer(minLength: 8)
          listenButtons(word)
        }

        VStack(alignment: .leading, spacing: 8) {
          name(word)
          listenButtons(word)
        }
      }

      if playback.pace != nil {
        SoundFailedNote(state: audio.state)
      }

      if let tip = word.tip {
        LessonRichText(tip)
          .typeStyle(.body)
      }
    }
    .padding(.leading, 12)
    .overlay(alignment: .leading) {
      Rectangle().fill(.border).frame(width: 2)
    }
    .announcesStatus(
      playback.pace == nil ? nil : audio.state.limit.flatMap { limitWords?.said($0, nil) }
    )
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("How to say \(word.text)", tableName: "Player"))
  }

  private func name(_ word: SpokenHeard.PracticeWord) -> some View {
    SoundsLikeLine(
      word: word.text, respelling: word.respelling, romanization: word.romanization,
      language: language)
  }

  private func canCompare(_ word: SpokenHeard.PracticeWord) -> Bool {
    take != nil && playback.clip(for: word) != nil
  }

  @ViewBuilder
  private func listenButtons(_ word: SpokenHeard.PracticeWord) -> some View {
    if canPlay(word) || canCompare(word) {
      FlowLayout(spacing: 6) {
        if canCompare(word) {
          Button {
            play(word, paces: [], compare: true)
          } label: {
            Label {
              Text("Your answer", tableName: "Player")
            } icon: {
              Image(systemName: "waveform")
            }
          }
        }

        if canPlay(word) {
          ListenButtons(pace: playback.pace, state: audio.state) { press(word, $0) }
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }

  private func canPlay(_ word: SpokenHeard.PracticeWord) -> Bool {
    word.audioUrl.flatMap(URL.init(string:)) != nil
      || (word.respelling == nil && audio.speak() != nil)
  }

  private func select(_ index: Int) {
    selected = index
    play(heard.wordsToPractice[index], paces: [.normal, .slow], compare: true)
  }

  private func press(_ word: SpokenHeard.PracticeWord, _ pace: ListenPace) {
    if playback.pace == pace, audio.state == .loading || audio.state == .playing {
      playback.stop(audio)
    } else {
      play(word, paces: [pace])
    }
  }

  private func play(
    _ word: SpokenHeard.PracticeWord, paces: [ListenPace], compare: Bool = false
  ) {
    playback.play(word, audio: audio, language: language, paces: paces, take: compare ? take : nil)
  }
}

/// What we heard, with its sound under it where the line has its own. Nothing the learner can't
/// read. A missed line with all its words has nothing marked in it, so what came beside them is
/// marked here.
struct HeardTranscript: View {
  let heard: SpokenHeard
  let needsSound: Bool
  let transcript: String?
  var missedLine: String?

  var body: some View {
    if let transcript, !transcript.isEmpty, !isUnread || heard.transcriptRomanization != nil {
      VStack(alignment: .leading, spacing: 8) {
        Text("What we heard", tableName: "Player")
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)
        VStack(alignment: .leading, spacing: 4) {
          if let changes {
            AnswerDiffText(text: VerdictDiff.text(changes))
              .typeStyle(.section.weight(.regular))
              .accessibilityLabel(Text(verbatim: transcript))
          } else {
            Text(verbatim: transcript.keepingWordsWhole)
              .typeStyle(.section.weight(.regular))
          }
          if isUnread, let sound = heard.transcriptRomanization {
            Text(verbatim: sound)
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
          }
        }
      }
    }
  }

  private var isUnread: Bool {
    needsSound && transcript?.isWrittenInLatin == false
  }

  private var changes: [AnswerDiff.Part]? {
    guard let missedLine, let transcript, heard.words.allSatisfy({ $0.status == .correct }) else {
      return nil
    }

    return AnswerDiff.diff(answer: transcript, correct: missedLine)
  }
}

@MainActor
@Observable
final class SpokenWordPlayback {
  @ObservationIgnored private(set) var playing: Task<Void, Never>?
  /// The pace last heard; nil while the learner's own take plays.
  private(set) var pace: ListenPace?
  private var unavailable: Set<Range<Int>> = []

  func clip(for word: SpokenHeard.PracticeWord) -> Range<Int>? {
    guard let clip = word.takeClip, !unavailable.contains(clip) else { return nil }
    return clip
  }

  func stop(_ audio: LessonAudio) {
    playing?.cancel()
    playing = nil
    pace = nil
    audio.stop()
  }

  func leave(_ audio: LessonAudio) {
    stop(audio)
    unavailable.removeAll()
  }

  func play(
    _ word: SpokenHeard.PracticeWord, audio: LessonAudio, language: String,
    paces: [ListenPace], take: Data?
  ) {
    let recording = word.audioUrl.flatMap(URL.init(string:))
    stop(audio)
    playing = Task { [weak self] in
      guard !Task.isCancelled else { return }
      if let take, let clip = self?.clip(for: word) {
        do {
          try await audio.playTake(take, milliseconds: clip)
        } catch is CancellationError {
          return
        } catch {
          if !Task.isCancelled { self?.unavailable.insert(clip) }
        }
      }

      for next in paces {
        guard !Task.isCancelled, let self else { return }
        pace = next

        if word.respelling == nil, let speak = audio.speak() {
          let line = SpokenLine(
            text: word.text, language: language, romanization: word.romanization)
          await speak(line, recording, next.rate)
        } else if let recording {
          await audio.play(recording, rate: next.rate)
        }

        // A word that can't play won't play slowly either, so its failure stays on screen.
        if case .failed = audio.state { return }
      }
    }
  }
}
