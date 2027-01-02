import SwiftUI

/// Icons with a word each, over the lesson's first words.
struct DrawnOpeningPictures: View {
  @Environment(\.lessonIcons) private var icons

  let opening: DrawnOpening

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      ForEach(Array(opening.pictures.enumerated()), id: \.offset) { _, picture in
        VStack(spacing: 8) {
          DrawnIcon(icon: icons[picture.icon] ?? nil, size: 64)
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
          Rectangle()
            .fill(.page)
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
  @Environment(\.lessonIcons) private var icons

  let uses: DrawnUses
  let own: String?

  var body: some View {
    DividedRows {
      ForEach(Array(uses.rows.enumerated()), id: \.offset) { _, row in
        HStack(spacing: 12) {
          DrawnIcon(icon: icons[row.icon] ?? nil, size: 44)

          VStack(alignment: .leading, spacing: 2) {
            Text(withSigns: row.name)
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

      // Last, so a line that's ready after the screen shows moves nothing.
      if let own {
        HStack(spacing: 12) {
          Image(systemName: "person")
            .imageScale(.large)
            .foregroundStyle(.mutedForeground)
            .frame(width: 44, height: 44)
            .background(Color(.muted), in: .circle)
          LessonRichText(own)
            .typeStyle(.snugReading)
            .foregroundStyle(Color(.foreground))
            .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(
          Text(
            "Your example: \(LessonRichText.spoken(own))", tableName: "Player",
            comment: "VoiceOver label of the learner's personal example"))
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
  /// The tool a screen of the lesson's own shows, and whether it did.
  let explore: ActivityExploreContent?
  /// The learner's own example, for the screen that has room for one.
  let ownExample: String?
  let isWatched: Bool
  let watched: @MainActor () -> Void

  var body: some View {
    switch part {
    case .screen:
      if !isPaneSplit, !isUnderWords { drawing }
      words
      if !isPaneSplit, isUnderWords { drawing }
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
      case .tool(let tool): title ?? tool.text
      }
    return LessonRichText.spoken(words)
  }

  private var isUnderWords: Bool {
    switch drawn {
    case .tool, .uses: true
    case .attempt, .still, .watch: false
    }
  }

  @ViewBuilder
  private var drawing: some View {
    switch drawn {
    case .uses(let uses):
      DrawnUsesRows(uses: uses, own: ownExample)
    case .tool(let tool):
      ShownToolView(tool: tool, explore: explore, isDone: isWatched, onDone: watched)
    case .attempt, .still, .watch:
      if let stage { picture(on: stage) }
    }
  }

  @ViewBuilder
  private func picture(on stage: DrawingStage) -> some View {
    switch drawn {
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
        .onTapGesture { player.tap(soundsEnabled: soundsEnabled) }
      }
    case .tool, .uses: EmptyView()
    }
  }

  @ViewBuilder
  private var words: some View {
    switch drawn {
    case .uses(let uses): told(uses.text)
    case .still(let still): told(still.text)
    case .watch(let watch): told(watch.text)
    case .tool(let tool): told(tool.text)
    case .attempt(let attempt): DrawnTask(text: attempt.text, ask: attempt.ask)
    }
  }

  private func told(_ text: String) -> some View {
    LessonScreenText(title: title, text: text, marks: nil)
      .typeStyle(.lessonText)
  }
}

/// They read what's about to happen, press, and the tool does it. Why comes only once it's over.
private struct ShownToolView: View {
  @Environment(\.activityRenderers) private var renderers

  let tool: ShownTool
  let explore: ActivityExploreContent?
  let isDone: Bool
  let onDone: @MainActor () -> Void

  var body: some View {
    if let content = tool.rhythm.map(Self.rhythm) ?? explore.map({ ($0.template, $0.payload) }),
      let renderer = renderers.renderer(for: content.0)
    {
      renderer.canvas(
        ActivityCanvasContext(
          preview: true,
          shown: ShownWords(word: tool.word, line: tool.after, isDone: isDone, onDone: onDone),
          template: content.0, payload: content.1, check: nil, phase: .answering, answer: nil,
          setAnswer: { _ in }, complete: { _ in }, data: explore?.data,
          codeLanguage: explore?.codeLanguage))
    }
  }

  /// Nobody taps a rhythm that's only heard, so how close a tap has to be says nothing.
  private static func rhythm(_ heard: ShownTool.Rhythm) -> (String, JSONValue) {
    (
      "rhythmTapper",
      .object([
        "fields": .object([
          "pattern": .string(heard.pattern), "rounds": .number(1),
          "stepsPerBeat": .number(Double(heard.stepsPerBeat)),
          "tempo": .number(Double(heard.tempo)), "toleranceMs": .number(0),
        ])
      ])
    )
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
          SeeAgainButton(isRunning: isRunning, action: seeAgain)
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
