import SwiftUI

struct ReplyLine: Equatable, Sendable {
  let id: String
  let partner: String
  let text: String
  let language: String

  init?(step: LessonStep, language: String?) {
    guard case .language(let exercise, _) = step.content, exercise.kind == .reply,
      let partner = exercise.content.partner, let line = exercise.content.thread?.last, let language
    else { return nil }
    id = step.id
    self.partner = partner
    self.text = line.text
    self.language = language
  }

  var direction: LayoutDirection {
    Locale.Language(identifier: language).characterDirection == .rightToLeft
      ? .rightToLeft : .leftToRight
  }
}

extension EnvironmentValues {
  @Entry var replyLine: ReplyLine?
  /// What the learner sent on the conversation's earlier turns, by the lesson's sentence for each.
  @Entry var sentReplies: [String: String] = [:]
}

struct ReplyPrompt: View {
  @Environment(\.lessonPageHeight) private var height
  @Environment(\.isPaneSplit) private var split
  @Environment(\.answerArrives) private var arrives
  @ScaledMetric(relativeTo: .body) private var turnReserve: CGFloat = 590
  @Environment(\.replyLine) private var reply
  @Environment(\.sentReplies) private var sent
  @Environment(\.lessonAudio) private var audio
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var shown = false
  @State private var rise: CGFloat = 0

  let exercise: LanguageExercise

  var body: some View {
    if let partner = exercise.content.partner, let lines = exercise.content.thread,
      let latest = lines.last
    {
      VStack(alignment: .leading, spacing: 16) {
        HStack(spacing: 10) {
          Image(systemName: "person")
            .typeStyle(.note)
            .foregroundStyle(.primary)
            .frame(width: 32, height: 32)
            .background(Color.muted, in: .circle)
            .accessibilityHidden(true)
          Text(partner)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .accessibilityAddTraits(.isHeader)
        }

        VStack(alignment: .leading, spacing: 12) {
          if lines.count > 1 {
            let past = lines.dropLast()
            ViewThatFits(in: .vertical) {
              history(past)
              if past.count > 2 {
                history(past.suffix(3))
                history(past.suffix(2))
              }
              history(past.suffix(1))
              Color.clear.frame(height: 0)
            }
            .frame(
              maxHeight: split ? nil : min(CGFloat(past.count) * 44, max(0, height - turnReserve)),
              alignment: .bottom)
          }

          ShareRow(share: 0.85) {
            VStack(alignment: .leading, spacing: 4) {
              Group {
                if let meaning = latest.translation, meaning != latest.text {
                  HintedWord(
                    word: latest.text, translation: meaning, isShown: $shown, presents: false)
                } else {
                  Text(latest.text)
                }
              }
              .accessibilityLabel(latest.spoken)
              if let romanization = latest.romanization {
                Text(romanization)
                  .typeStyle(.note)
                  .foregroundStyle(.mutedForeground)
                  .accessibilityHidden(true)
              }
            }
            .typeStyle(.reading)
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(.boxBackground, in: Self.theirBubble)
            .overlay(Self.theirBubble.strokeBorder(.border))
            // Above the bubble, so the meaning never covers the cue the learner reads next.
            .meaningPopover(latest.translation ?? "", isPresented: $shown, arrowEdge: .bottom)

            if let reply, audio.speak() != nil {
              LessonAudioButton(url: nil, style: .inline, line: reply)
                .keyboardShortcut("p", modifiers: [])
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(
          Text(
            "The conversation so far", tableName: "Player",
            comment: "VoiceOver: the conversation before a reply")
        )
        .offset(y: rise)
        .onChange(of: lines.count) { old, count in
          shown = false
          guard count > old, arrives, !reduceMotion else { return }
          rise = 16
          withAnimation(.easeOut(duration: .beat)) { rise = 0 }
        }
      }
    }
  }

  private func history(_ lines: ArraySlice<LanguageExercise.Content.Line>) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(lines.indices, id: \.self) { index in
        let line = lines[index]
        if line.speaker == .you {
          let text = sent[line.text] ?? line.text
          LearnerBubble(words: text)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(line.speaker.label(text))
        } else {
          ShareRow(share: 0.85) {
            Text(line.text)
              .typeStyle(.body)
              .padding(.horizontal, 12)
              .padding(.vertical, 8)
              .overlay(Self.theirBubble.strokeBorder(.border))
              .accessibilityLabel(line.spoken)
          }
        }
      }
    }
    .foregroundStyle(.mutedForeground)
    .fixedSize(horizontal: false, vertical: true)
  }

  fileprivate static let theirBubble = UnevenRoundedRectangle(
    topLeadingRadius: Radius.xxl, bottomLeadingRadius: Radius.sm,
    bottomTrailingRadius: Radius.xxl, topTrailingRadius: Radius.xxl, style: .continuous)
}

extension LanguageExercise.Content.Line {
  fileprivate var spoken: Text { speaker.label(text) }
}

extension LanguageExercise.Content.Line.Speaker {
  fileprivate func label(_ text: String) -> Text {
    switch self {
    case .them:
      Text(
        "They say: \(text)", tableName: "Player",
        comment: "VoiceOver: the other person's line in a conversation")
    case .you:
      Text(
        "You say: \(text)", tableName: "Player",
        comment:
          "[spoken-lead-in] Read by a screen reader before one of the learner's lines in a lesson's conversation, like a script names who speaks: present tense, the same form as \"They say:\". After a miss the line is the right reply, which the learner didn't say."
      )
    }
  }
}

struct ReplyBubble<Tiles: View>: View {
  @Environment(\.layoutDirection) private var direction
  let cue: String
  let isEmpty: Bool
  let isRight: Bool
  let hasReadings: Bool
  @ViewBuilder let tiles: Tiles

  var body: some View {
    let shape = UnevenRoundedRectangle(
      topLeadingRadius: Radius.xxl, bottomLeadingRadius: Radius.xxl,
      bottomTrailingRadius: Radius.sm, topTrailingRadius: Radius.xxl, style: .continuous)
    ShareRow(share: 0.8, edge: .trailing) {
      VStack(alignment: .trailing, spacing: 8) {
        Text(cue)
          .typeStyle(.body)
          .multilineTextAlignment(.trailing)
          .wholeWords(
            LineBreaks.pieces(of: cue).joined(separator: " "), in: .body, alignment: .trailing,
            balanced: true
          )
          .accessibilityHidden(true)
        tiles
          .frame(maxWidth: .infinity, minHeight: hasReadings ? 124 : 96, alignment: .topLeading)
          // A page that fills the screen would squeeze the box to its least height, under its words.
          .fixedSize(horizontal: false, vertical: true)
          .padding(8)
          .background(isRight ? Color.success.opacity(0.09) : .clear, in: shape)
          .overlay(
            shape.strokeBorder(
              isRight ? Color.success : Color(.input),
              style: StrokeStyle(lineWidth: 1, dash: isEmpty ? [4, 3] : []))
          )
          .overlay(alignment: .bottomLeading) {
            if isRight {
              Image(systemName: "checkmark")
                .typeStyle(.note)
                .foregroundStyle(.success)
                .padding(.bottom, 8)
                .offset(x: direction == .rightToLeft ? 26 : -26)
                .accessibilityHidden(true)
            }
          }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text(verbatim: cue))
  }
}

struct ReplyExplanation: View {
  let exercise: LanguageExercise
  let sent: [String: String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("The conversation so far", tableName: "Player")
        .typeStyle(.note.weight(.medium))
        .foregroundStyle(.mutedForeground)
        .accessibilityAddTraits(.isHeader)
      if let lines = exercise.content.thread {
        ForEach(lines.indices, id: \.self) { index in
          let line = lines[index]
          if line.speaker == .you {
            sentRow(line.text, reading: line.romanization, meaning: line.translation)
          } else {
            row(line.text, speaker: .them, reading: line.romanization, meaning: line.translation)
          }
        }
      }
      if let sentence = exercise.sentence {
        sentRow(sentence.sentence, reading: sentence.romanization, meaning: sentence.translation)
      }
    }
  }

  /// The learner's own accepted reply when this device knows it. The lesson's reading and meaning
  /// are the lesson sentence's, which can say more than the learner did, so another reply shows
  /// neither.
  private func sentRow(_ sentence: String, reading: String?, meaning: String?) -> some View {
    let text = sent[sentence] ?? sentence
    let isLessons = text == sentence
    return row(
      text, speaker: .you, reading: isLessons ? reading : nil, meaning: isLessons ? meaning : nil)
  }

  private func row(
    _ text: String, speaker: LanguageExercise.Content.Line.Speaker, reading: String?,
    meaning: String?
  ) -> some View {
    let words = VStack(alignment: .leading, spacing: 2) {
      Text(text)
        .typeStyle(.reading)
        .accessibilityLabel(speaker.label(text))
      if let reading {
        Text(reading)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
      if let meaning, meaning != text {
        Text(meaning)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    return ShareRow(share: 0.85, edge: speaker == .you ? .trailing : .leading) {
      if speaker == .you {
        words.learnerBubble()
      } else {
        words
          .padding(.horizontal, 14)
          .padding(.vertical, 10)
          .overlay(ReplyPrompt.theirBubble.strokeBorder(.border))
      }
    }
  }
}
