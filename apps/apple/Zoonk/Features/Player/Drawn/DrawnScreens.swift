import SwiftUI

/// Icons with a word each, over the lesson's first words.
struct DrawnOpeningPictures: View {
  @Environment(\.drawingStage) private var stage

  let opening: DrawnOpening

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      ForEach(Array(opening.pictures.enumerated()), id: \.offset) { _, picture in
        VStack(spacing: 8) {
          DrawnIcon(icon: stage?.book.icons[picture.icon], size: 64)
          Text(verbatim: picture.label)
            .typeStyle(.body.weight(.semibold))
            .foregroundStyle(Color(.foreground))
            .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
      }
    }
    .padding(.vertical, 4)
    .drawnGround(isTouched: false)
  }
}

extension View {
  /// A drawing that's only looked at is part of the page, like a picture in a book, and the page's
  /// dots fade out before it. The panel says it's one to touch.
  @ViewBuilder
  fileprivate func drawnGround(isTouched: Bool) -> some View {
    if isTouched {
      activityPanel()
    } else {
      padding(.vertical, 8)
        .background {
          Color(.background)
            .padding(-12)
            .blur(radius: 6)
        }
    }
  }
}

/// An icon that isn't drawn yet keeps its room.
struct DrawnIcon: View {
  let icon: LessonIcon?
  let size: CGFloat

  var body: some View {
    if let icon {
      LessonIconImage(icon: icon, size: size)
    } else {
      Color.clear.frame(width: size, height: size)
    }
  }
}

struct DrawnUsesRows: View {
  @Environment(\.drawingStage) private var stage

  let uses: DrawnUses

  var body: some View {
    DividedRows {
      ForEach(Array(uses.rows.enumerated()), id: \.offset) { _, row in
        HStack(spacing: 12) {
          DrawnIcon(icon: stage?.book.icons[row.icon], size: 44)

          VStack(alignment: .leading, spacing: 2) {
            Text(verbatim: row.name)
              .typeStyle(.snugReading.weight(.semibold))
              .foregroundStyle(Color(.foreground))
            Text(verbatim: row.does)
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
          }
          .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// An explanation of a drawn lesson: the drawing, then the words. On a spread the drawing faces them.
struct DrawnExplanationView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit
  @Environment(\.drawingStage) private var stage

  let drawn: DrawnExplanation
  let title: String?
  let player: DrawnPlayer?
  let part: LessonStepPart
  let soundsEnabled: Bool

  var body: some View {
    switch part {
    case .screen:
      if !isPaneSplit, !isUses { drawing }
      words
      if !isPaneSplit, isUses { drawing }
    case .turn:
      if isPaneSplit { drawing }
    }
  }

  private var name: String {
    let words =
      switch drawn {
      case .uses(let uses): title ?? uses.text
      case .still(let still): title ?? still.text
      case .watch(let watch): title ?? watch.text
      case .attempt(let attempt): attempt.ask
      }
    return LessonRichText.spoken(words)
  }

  private var isUses: Bool {
    if case .uses = drawn { true } else { false }
  }

  @ViewBuilder
  private var drawing: some View {
    if let stage {
      switch drawn {
      case .uses(let uses):
        DrawnUsesRows(uses: uses)
      case .still(let still):
        DrawingView(
          stage: stage, place: still.place, marks: Set(still.marks), look: still.look, name: name
        )
        .drawnGround(isTouched: false)
      case .watch, .attempt:
        if let player {
          PlayedDrawing(
            stage: stage, player: player, name: name, soundsEnabled: soundsEnabled
          )
          .drawnGround(isTouched: player.isTouched)
          .contentShape(.rect)
          .onTapGesture {
            if case .watch = drawn {
              player.press(soundsEnabled: soundsEnabled)
            } else {
              player.pointAtButton()
            }
          }
        }
      }
    }
  }

  @ViewBuilder
  private var words: some View {
    switch drawn {
    case .uses(let uses): told(uses.text)
    case .still(let still): told(still.text)
    case .watch(let watch): told(watch.text)
    case .attempt(let attempt): DrawnTask(text: attempt.text, ask: attempt.ask)
    }
  }

  private func told(_ text: String) -> some View {
    LessonScreenText(title: title, text: text, marks: nil)
      .typeStyle(.lessonText)
  }
}

/// One quiet line for what's new, and one bold line for what to do, which is enough by itself.
struct DrawnTask: View {
  let text: String?
  let ask: String

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let text {
        LessonContextText(text)
      }
      QuestionTitle(text: ask)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// What came out, up from the bar once the drawing stops.
struct DrawnResult: View {
  let tone: VerdictTone
  let word: String
  let line: String
  let isRunning: Bool
  /// Nil where there's nothing to run again.
  let seeAgain: (@MainActor () -> Void)?

  var body: some View {
    VerdictBar(tone: tone) {
      VerdictBarHeader(Text(verbatim: word.labelCased())) {
        EmptyView()
      } action: {
        if let seeAgain {
          Button(action: seeAgain) {
            Image(systemName: "arrow.counterclockwise")
              .typeStyle(.reading.weight(.medium).symbol())
              .foregroundStyle(Color(.foreground))
              .contentShape(MinimumHitArea())
          }
          .buttonStyle(.plain)
          .disabled(isRunning)
          .opacity(isRunning ? 0.4 : 1)
          .accessibilityLabel(
            Text(
              "See it again", tableName: "Player",
              comment:
                "VoiceOver name of the replay icon beside what came out of a lesson's drawing: it moves once more, slower."
            ))
        }
      }

      VerdictBarReason { LessonTextBlocks(line) }
        .environment(\.highlightsLessonTerms, true)
    }
  }
}

extension DrawnPlayer {
  func band(arrives: Bool, soundsEnabled: Bool) -> BarBand? {
    let runAgain: @MainActor () -> Void = { self.seeAgain(soundsEnabled: soundsEnabled) }

    switch screen {
    case .watching(let watching):
      guard watching.isSeen else { return nil }
      return BarBand(tone: .neutral, arrives: arrives) {
        DrawnResult(
          tone: .neutral, word: watching.watch.word, line: watching.watch.after,
          isRunning: watching.isRunning,
          seeAgain: runAgain)
      }
    case .trying(let trying):
      guard let answer = trying.answer else { return nil }
      return BarBand(tone: answer.tone.verdict, arrives: arrives) {
        DrawnResult(
          tone: answer.tone.verdict, word: answer.word, line: answer.line,
          isRunning: trying.phase != .resting,
          seeAgain: trying.canSeeAgain && book.changes(at: trying.place) ? runAgain : nil)
      }
    }
  }

  /// What VoiceOver hears as the result comes up: what the film ended on, then the words about it.
  var said: String? {
    let result: [String]? =
      switch screen {
      case .watching(let watching):
        watching.isSeen ? [watching.watch.word, watching.watch.after] : nil
      case .trying(let trying): trying.answer.map { [$0.word, $0.line] }
      }

    return result.map { words in
      ((book.places[place].film.isEmpty ? [] : [label].compactMap(\.self)) + words)
        .joinedSentences()
    }
  }
}

extension DrawnAnswer.Tone {
  fileprivate var verdict: VerdictTone {
    switch self {
    case .almost: .almost
    case .neutral: .neutral
    case .right: .right
    }
  }
}
