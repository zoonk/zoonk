import SwiftUI

/// Main's `LessonSpokenWords`: the sentence as heard, each word marked right, different or missed.
/// A word to practice is a button: picking it plays it at normal speed, then slowly, and shows how
/// it sounds and its tip.
struct LessonSpokenWordsView: View {
  @Environment(\.lessonAudio) private var audio
  @Environment(\.colorSchemeContrast) private var contrast
  @State private var failed: Range<Int>?
  @State private var selected = 0
  @State private var playing: Task<Void, Never>?

  let heard: SpokenHeard
  let language: String
  var take: Data?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("What we heard", tableName: "Player")
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      FlowLayout(spacing: 6) {
        ForEach(Array(heard.words.enumerated()), id: \.offset) { _, word in
          if word.status != .correct,
            let index = heard.wordsToPractice.firstIndex(where: { $0.text == word.text })
          {
            Button {
              select(index)
            } label: {
              HeardWordText(word: word)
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
          } else {
            HeardWordText(word: word)
          }
        }
      }
      .typeStyle(.section.weight(.regular))

      if heard.wordsToPractice.indices.contains(selected) {
        practice(heard.wordsToPractice[selected])
      }
    }
    .onChange(of: take) {
      playing?.cancel()
      audio.stop()
      failed = nil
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
      FlowLayout(spacing: 6) {
        if take != nil, let clip = word.takeClip, clip != failed {
          Button {
            play(word, rates: [], compare: true)
          } label: {
            Label {
              Text("Your answer", tableName: "Player")
            } icon: {
              Image(systemName: "waveform")
            }
          }
        }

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
    word.audioUrl.flatMap(URL.init(string:)) != nil || audio.speak != nil
  }

  private func select(_ index: Int) {
    selected = index
    play(heard.wordsToPractice[index], rates: [1, LessonAudio.slowRate], compare: true)
  }

  private func play(_ word: SpokenHeard.PracticeWord, rates: [Float], compare: Bool = false) {
    let recording = word.audioUrl.flatMap(URL.init(string:))
    playing?.cancel()
    audio.stop()
    playing = Task {
      guard !Task.isCancelled else { return }
      if compare, let take, let clip = word.takeClip, clip != failed {
        do {
          try await audio.playTake(take, milliseconds: clip)
        } catch is CancellationError {
          return
        } catch {
          if !Task.isCancelled { failed = clip }
        }
      }

      for rate in rates {
        guard !Task.isCancelled else { return }

        if let speak = audio.speak {
          await speak(word.text, language, recording, rate)
        } else if let recording {
          await audio.play(recording, rate: rate)
        }
      }
    }
  }
}
