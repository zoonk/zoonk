import SwiftUI

struct LessonSpokenWordsView: View {
  @Environment(\.lessonAudio) private var audio
  @Environment(\.colorSchemeContrast) private var contrast
  @State private var selected = 0
  @State private var playing: Task<Void, Never>?

  let heard: SpokenHeard
  let language: String
  var transcript: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let transcript, !transcript.isEmpty {
        Text("What we heard", tableName: "Player")
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)
        Text(verbatim: transcript)
          .typeStyle(.section.weight(.regular))
      }

      if heard.wordsToPractice.count > 1 {
        FlowLayout(spacing: 6) {
          ForEach(Array(heard.wordsToPractice.enumerated()), id: \.offset) { index, word in
            Button {
              select(index)
            } label: {
              Text(verbatim: word.text)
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
    .onDisappear {
      playing?.cancel()
      audio.stop()
    }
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

      if let tip = word.tip {
        LessonRichText(tip)
          .typeStyle(.body)
      }
    }
    .padding(.leading, 12)
    .overlay(alignment: .leading) {
      Rectangle().fill(.border).frame(width: 2)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text("How to say \(word.text)", tableName: "Player"))
  }

  private func name(_ word: SpokenHeard.PracticeWord) -> some View {
    SoundsLikeLine(word: word.text, respelling: word.respelling, language: language)
  }

  @ViewBuilder
  private func listenButtons(_ word: SpokenHeard.PracticeWord) -> some View {
    if canPlay(word) {
      HStack(spacing: 6) {
        Button {
          play(word, rates: [1])
        } label: {
          Label {
            Text("Listen", tableName: "Player")
          } icon: {
            Image(systemName: "speaker.wave.2")
          }
        }

        Button {
          play(word, rates: [LessonAudio.slowRate])
        } label: {
          Label {
            Text("Slowly", tableName: "Player")
          } icon: {
            SnailIcon()
          }
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }

  private func canPlay(_ word: SpokenHeard.PracticeWord) -> Bool {
    word.audioUrl.flatMap(URL.init(string:)) != nil
      || (word.respelling == nil && audio.speak != nil)
  }

  private func select(_ index: Int) {
    selected = index
    play(heard.wordsToPractice[index], rates: [1, LessonAudio.slowRate])
  }

  private func play(_ word: SpokenHeard.PracticeWord, rates: [Float]) {
    let recording = word.audioUrl.flatMap(URL.init(string:))
    playing?.cancel()
    audio.stop()
    guard canPlay(word) else { return }
    playing = Task {
      for rate in rates {
        guard !Task.isCancelled else { return }

        if word.respelling == nil, let speak = audio.speak {
          await speak(word.text, language, recording, rate)
        } else if let recording {
          await audio.play(recording, rate: rate)
        }
      }
    }
  }
}
