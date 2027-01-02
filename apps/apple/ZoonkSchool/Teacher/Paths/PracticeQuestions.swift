import SwiftUI

/// A question of a practice as its teacher reads it before giving it: every answer, with the right one marked.
struct QuestionToGive: Hashable, Sendable, Decodable, Identifiable {
  struct Choice: Hashable, Sendable, Decodable {
    let isRight: Bool
    /// What a child who doesn't read yet touches.
    let picture: PracticeImage?
    /// Nil for true and false, whose words are the app's.
    let text: String?
  }

  struct Support: Hashable, Sendable, Decodable {
    let context: String?
    let image: PracticeImage?
    let visual: LessonVisual?
  }

  let itemId: String
  let text: String
  let language: String
  let support: Support
  let choices: [Choice]
  /// It asked by a voice, for a child who doesn't read yet.
  let audioUrl: URL?

  var id: String { itemId }
}

/// What a practice asks.
struct PracticeQuestions: View {
  let read: Resource<[QuestionToGive]>

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let questions):
        VStack(alignment: .leading, spacing: 28) {
          ForEach(Array(questions.enumerated()), id: \.element.id) { index, question in
            AccessibilityStack(alignment: .firstTextBaseline, spacing: 12) {
              Text(index + 1, format: .number)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
                .accessibilityHidden(true)
              AskedQuestion(question: question)
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, 8)
      case .failed, .empty: PartNotRead(read: read)
      case .idle, .loading: ProgressView().frame(maxWidth: .infinity, minHeight: 96)
      }
    }
    .loads(read, refreshable: false)
  }
}

private struct AskedQuestion: View {
  let question: QuestionToGive

  var body: some View {
    let support = question.support

    VStack(alignment: .leading, spacing: 12) {
      AccessibilityStack(alignment: .firstTextBaseline, spacing: 12) {
        LessonTextBlocks(question.text)
          .typeStyle(.snugReading.weight(.medium))
          .frame(maxWidth: .infinity, alignment: .leading)
        if let url = question.audioUrl { HearButton(url: url, owner: question.id) }
      }
      ItemSupportView(context: support.context, image: support.image, visual: support.visual)
      VStack(alignment: .leading, spacing: 8) {
        ForEach(Array(question.choices.enumerated()), id: \.offset) { index, choice in
          AnswerToSee(choice: choice, isFirst: index == 0)
        }
      }
    }
    .writtenIn(question.language)
  }
}

private struct AnswerToSee: View {
  private static let picture: CGFloat = 64

  @ScaledMetric(relativeTo: .subheadline) private var mark = 20.0

  let choice: QuestionToGive.Choice
  /// True comes before false.
  let isFirst: Bool

  private var words: String {
    choice.text
      ?? String(localized: TrueFalseWords.label(isTrue: isFirst, labels: .trueFalse))
  }

  var body: some View {
    HStack(alignment: choice.picture == nil ? .firstTextBaseline : .center, spacing: 8) {
      DoneMark()
        .opacity(choice.isRight ? 1 : 0)
        .frame(width: mark)
      if let url = choice.picture.flatMap({ URL(string: $0.url) }) {
        AsyncImage(url: url) { phase in
          if let image = phase.image { image.resizable().scaledToFit() } else { Color.muted }
        }
        .frame(width: Self.picture, height: Self.picture)
        .clipShape(.rect(cornerRadius: Radius.md, style: .continuous))
        .accessibilityHidden(true)
      }
      LessonTextBlocks(words)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .typeStyle(choice.isRight ? .body.weight(.medium) : .body)
    .foregroundStyle(choice.isRight ? Color(.foreground) : .mutedForeground)
    .accessibilityElement(children: .combine)
    .accessibilityValue(
      choice.isRight
        ? Text("Right", tableName: "Teacher", comment: "[button] A student's answer is right.")
        : Text(verbatim: ""))
  }
}

/// Says a question as a child who doesn't read yet hears it.
private struct HearButton: View {
  @Environment(\.lessonAudio) private var lessonAudio

  let url: URL
  let owner: String

  private var audio: LessonAudio { lessonAudio.owned(by: owner) }

  var body: some View {
    let state = audio.state

    Button {
      if state == .loading || state == .playing {
        audio.stop()
      } else {
        Task { await audio.play(url) }
      }
    } label: {
      Label {
        words(state)
      } icon: {
        Image(systemName: symbol(state)).coveredBySpinner(state == .loading)
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .onDisappear { audio.stop() }
  }

  private func words(_ state: SpeechPlayer.State) -> Text {
    switch state {
    case .failed: Text("That didn’t play. Try again.", tableName: "Messages")
    case .loading, .playing: Text("Stop", tableName: "Family")
    case .idle:
      Text("Listen", tableName: "Family", comment: "[play-sound] A button that plays a sound")
    }
  }

  private func symbol(_ state: SpeechPlayer.State) -> String {
    switch state {
    case .failed: "arrow.counterclockwise"
    case .idle, .loading: "speaker.wave.2"
    case .playing: "stop.fill"
    }
  }
}
