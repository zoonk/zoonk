import SwiftUI

struct LanguageStepView: View {
  let step: LessonStep
  let exercise: LanguageExercise
  let wordHints: WordHints?
  let context: LessonStepContext
  let part: LessonStepPart
  @Binding var cantListen: Bool

  var body: some View {
    switch (exercise.kind, part) {
    case (.vocabulary, _):
      VocabularyView(exercise: exercise, wordHints: wordHints, part: part)
    case (.alphabet, .screen):
      AlphabetView(exercise: exercise)
    case (.multipleChoice, _):
      MultipleChoiceView(step: step, exercise: exercise, context: context, part: part)
    case (.translation, _):
      TranslationView(exercise: exercise, context: context, part: part, cantListen: cantListen)
    case (.fillBlank, .screen):
      if let question = exercise.content.question {
        LessonQuestionText(text: question)
      }
    case (.fillBlank, .turn):
      FillBlankView(exercise: exercise, context: context)
    case (.reading, _), (.reply, _), (.listening, _):
      ArrangeWordsView(exercise: exercise, context: context, part: part, cantListen: $cantListen)
    case (.matchColumns, .screen):
      LessonQuestionText(
        text: exercise.content.question
          ?? String(
            localized: "Match the pairs.", table: "Player"))
    case (.matchColumns, .turn):
      MatchColumnsView(exercise: exercise, context: context)
    default:
      EmptyView()
    }
  }
}

/// Main's prompt audio: a recording the screen is about (a word, a letter, a sentence to hear).
struct LessonAudioButton: View {
  enum Style {
    case bar
    /// Right after the word or letter; the bar's button on the same screen takes P.
    case inline
  }

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.lessonAudio) private var audio
  @Environment(LessonPromptAudio.self) private var prompt

  let url: URL?
  let style: Style
  /// The same recording slower. Each button shows Pause only for the sound it started.
  var slow = false
  var line: ReplyLine?
  /// An inline button P plays, on a screen whose bar has none.
  var takesKey = false

  var body: some View {
    if url != nil || line != nil {
      let isPlaying = url.map { prompt.isPlaying($0, slow: slow) } ?? (prompt.playingLine == line)
      let toggle = {
        if let url {
          prompt.toggle(url, slow: slow, audio: audio)
        } else if let line {
          prompt.toggle(line, audio: audio)
        }
      }
      let button = Button(action: toggle) {
        Label {
          if isPlaying {
            Text(
              "Pause pronunciation", tableName: "Player")
          } else if slow {
            Text("Play slowly", tableName: "Player")
          } else {
            Text(
              "Play pronunciation", tableName: "Player"
            )
          }
        } icon: {
          // Pause is narrower than the speaker, so keeping the speaker's room leaves the word and
          // the bar where they are while it plays.
          ZStack {
            if slow {
              SnailIcon().opacity(isPlaying ? 0 : 1)
            } else {
              Image(systemName: "speaker.wave.2").opacity(isPlaying ? 0 : 1)
            }
            if isPlaying { Image(systemName: "pause.fill") }
          }
        }
        .labelStyle(.iconOnly)
        .modifier(Fit(style: style, isPlaying: isPlaying))
      }

      switch style {
      case .bar:
        button
          .buttonStyle(.outline.icon)
          .controlSize(.large)
          .shortcut(.audio, isEnabled: isEnabled, perform: toggle)
          .containerValue(\.isBarReplay, true)
      case .inline where takesKey:
        button
          .buttonStyle(.borderless)
          .shortcut(.audio, isEnabled: isEnabled, perform: toggle)
      case .inline:
        button
          .buttonStyle(.borderless)
      }
    }
  }

  /// A button's hit region is its label's shape, so the sizes go on the label.
  private struct Fit: ViewModifier {
    @Environment(\.isEnabled) private var isEnabled

    let style: Style
    let isPlaying: Bool

    func body(content: Content) -> some View {
      switch style {
      case .bar:
        content.frame(minHeight: 32)
      case .inline:
        content
          .imageScale(.large)
          .foregroundStyle(isPlaying ? Color(.foreground) : .mutedForeground)
          .opacity(isEnabled ? 1 : 0.5)
          .frame(minWidth: 44, minHeight: 44)
          .contentShape(.rect)
      }
    }
  }
}

/// Play and "Play slowly" right after a word, a letter or a line read aloud.
struct LessonInlineAudio: View {
  let url: URL?

  var body: some View {
    HStack(spacing: 0) {
      LessonAudioButton(url: url, style: .inline)
      LessonAudioButton(url: url, style: .inline, slow: true)
    }
  }
}

/// The bar's own button holds the P key, so these answer a press only.
struct LessonPromptControls: View {
  @Environment(\.lessonAudio) private var audio
  @Environment(LessonPromptAudio.self) private var prompt

  let url: URL

  var body: some View {
    let normal = prompt.isPlaying(url, slow: false)
    let slow = prompt.isPlaying(url, slow: true)
    let idleIcon = prompt.failed == url ? "exclamationmark.circle" : "speaker.wave.2"

    HStack(spacing: 12) {
      Button {
        prompt.toggle(url, slow: false, audio: audio)
      } label: {
        Image(systemName: normal ? "pause.fill" : idleIcon)
          .imageScale(.large)
      }
      .accessibilityLabel(normal ? Self.pause : Text("Play again", tableName: "Player"))

      Button {
        prompt.toggle(url, slow: true, audio: audio)
      } label: {
        if slow { Image(systemName: "pause.fill") } else { SnailIcon() }
      }
      .accessibilityLabel(slow ? Self.pause : Text("Play slowly", tableName: "Player"))
    }
    .buttonStyle(.outline.round)
    .controlSize(.extraLarge)
  }

  private static var pause: Text {
    Text("Pause", tableName: "Player")
  }
}

/// Per lesson or practice question, above the layout, so folding or unfolding the screen neither
/// stops nor replays its prompt.
@MainActor
@Observable
final class LessonPromptAudio {
  private(set) var playingLine: ReplyLine?
  @ObservationIgnored private var seenReplies: Set<String> = []
  private(set) var playing: URL?
  private(set) var failed: URL?
  private(set) var isSlow = false
  private(set) var prompt: URL?
  /// Starts over with each screen, and when the child hears it again.
  var counted = CountedTouches()
  @ObservationIgnored private var followed: URL?
  @ObservationIgnored private var task: Task<Void, Never>?

  var isPlaying: Bool { playing != nil || playingLine != nil }

  /// The screen in view, or the prompt it shows, changed: the last prompt stops and this one plays
  /// once, on its own. `line`: one to say, heard before it's said; once it's judged (`isSaid`), only
  /// when the learner asks.
  func enter(prompt: URL?, line: URL? = nil, isSaid: Bool = false, audio: LessonAudio) {
    stop(audio: audio)
    self.prompt = prompt ?? line
    counted = CountedTouches()
    failed = nil
    followed = nil

    if let prompt = self.prompt, !isSaid {
      play(prompt, audio: audio, autoplay: true)
    }
  }

  func arrive(_ line: ReplyLine, autoplay: Bool, audio: LessonAudio) {
    guard seenReplies.insert(line.id).inserted, autoplay else { return }
    play(line, audio: audio, autoplay: true)
  }

  func toggle(_ line: ReplyLine, audio: LessonAudio) {
    if playingLine == line {
      stop(audio: audio)
    } else {
      play(line, audio: audio, autoplay: false)
    }
  }

  private func play(_ line: ReplyLine, audio: LessonAudio, autoplay: Bool) {
    guard let speak = audio.speak(autoplay: autoplay) else { return }
    stop(audio: audio)
    playingLine = line
    task = Task {
      guard !Task.isCancelled else { return }
      await speak(line.line, nil, 1)
      if !Task.isCancelled { playingLine = nil }
    }
  }

  func toggle(_ url: URL, slow: Bool? = nil, audio: LessonAudio) {
    if isPlaying(url, slow: slow) {
      stop(audio: audio)
    } else {
      play(url, audio: audio, autoplay: false, slow: slow ?? false)
    }
  }

  /// From its start, whatever was playing.
  func say(_ url: URL, audio: LessonAudio) {
    followed = nil
    play(url, audio: audio, autoplay: false, says: true)
  }

  /// Once, on its own, after what the learner did: a screen drawn again never repeats it.
  func follow(with url: URL, audio: LessonAudio) {
    guard followed != url else { return }
    followed = url
    play(url, audio: audio, autoplay: true, says: true)
  }

  func isPlaying(_ url: URL, slow: Bool? = nil) -> Bool {
    playing == url && (slow == nil || slow == isSlow)
  }

  private func stop(audio: LessonAudio) {
    guard playing != nil || playingLine != nil else { return }
    task?.cancel()
    task = nil
    playing = nil
    playingLine = nil
    audio.stop()
  }

  /// `says`: a line of a screen that's heard, whose words show once any of them can't play.
  private func play(
    _ url: URL, audio: LessonAudio, autoplay: Bool, slow: Bool = false, says: Bool = false
  ) {
    task?.cancel()
    playing = url
    isSlow = slow
    task = Task {
      guard !Task.isCancelled else { return }
      let result = await audio.play(url, rate: slow ? LessonAudio.slowRate : 1, autoplay: autoplay)

      if !Task.isCancelled {
        playing = nil
        if says || prompt == url { failed = result == .failed ? url : nil }
      }
    }
  }
}

/// On a spread, the word faces what it means, as in a bilingual reader.
private struct VocabularyView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit

  let exercise: LanguageExercise
  let wordHints: WordHints?
  let part: LessonStepPart

  var body: some View {
    if let word = exercise.word {
      switch part {
      case .screen:
        // Main names the step only for a screen reader, as its region's name.
        VStack(alignment: .leading, spacing: 4) {
          AccessibilityStack(spacing: 8) {
            Text(word.word.keepingWordsWhole)
              .typeStyle(.heroTitle)
              .accessibilityLabel(Text(verbatim: word.word))
            LessonInlineAudio(url: exercise.promptAudio)
          }
          if let romanization = word.romanization {
            Text(romanization).foregroundStyle(.mutedForeground)
          }
          if let pronunciation = word.pronunciation {
            Text(pronunciation).typeStyle(.body).foregroundStyle(.mutedForeground)
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Vocabulary", tableName: "Player"))

        if !isPaneSplit {
          meaning(word)
        }
      case .turn:
        if isPaneSplit {
          meaning(word)
        }
      }
    }
  }

  @ViewBuilder
  private func meaning(_ word: LanguageExercise.Word) -> some View {
    Text(word.translation)
      .typeStyle(.section.weight(.regular))

    if let wordHints {
      LessonWordHints(hints: wordHints)
    }
  }
}

/// A word's usage note and pronunciation tip: on its vocabulary screen, and after a translation is
/// checked.
struct LessonWordHints: View {
  let hints: WordHints

  /// One block, as main's: the hints sit close together, in its small text.
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let note = hints.note {
        hint(
          note, symbol: "lightbulb",
          name: String(
            localized: "Usage:", table: "Player"))
      }

      if let tip = hints.pronunciationTip {
        hint(
          tip, symbol: "ellipsis.message",
          name: String(
            localized: "Pronunciation tip:", table: "Player"))
      }
    }
    .typeStyle(.body)
  }

  /// Main's `WordHint`: its mark says which hint it is, and VoiceOver reads its name first.
  private func hint(_ text: String, symbol: String, name: String) -> some View {
    Label {
      LessonRichText(text)
    } icon: {
      Image(systemName: symbol)
        .foregroundStyle(.mutedForeground)
        .markColumn()
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "\(name) \(LessonRichText.spoken(text))"))
  }
}

private struct AlphabetView: View {
  @Environment(\.horizontalSizeClass) private var widthClass

  let exercise: LanguageExercise

  private var content: LanguageExercise.Content { exercise.content }

  var body: some View {
    // Main names the step only for a screen reader, as its region's name.
    VStack(alignment: .leading, spacing: 24) {
      VStack(alignment: .leading, spacing: 12) {
        AccessibilityStack(spacing: 8) {
          Text(content.symbol ?? "")
            .typeStyle(.letterReadout)
            .dynamicTypeSize(...DynamicTypeSize.accessibility5)
          LessonInlineAudio(url: exercise.promptAudio)
        }
        VStack(alignment: .leading, spacing: 4) {
          if let readingAid = content.readingAid {
            Text(readingAid).typeStyle(.section.weight(.medium))
          }
          if let pronunciation = content.pronunciation {
            Text(pronunciation).foregroundStyle(.mutedForeground)
          }
        }
      }

      if let forms = content.forms, !forms.isEmpty {
        letterForms(forms)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Alphabet", tableName: "Player",
        comment: "[alphabet-step] A lesson step that teaches one letter of an alphabet."))
  }

  private func letterForms(_ forms: [LanguageExercise.Content.Form]) -> some View {
    let column = GridItem(.flexible(), spacing: 24, alignment: .topLeading)

    return VStack(spacing: 16) {
      Divider()
      LazyVGrid(
        columns: Array(repeating: column, count: widthClass == .regular ? 4 : 2),
        alignment: .leading, spacing: 16
      ) {
        ForEach(forms, id: \.self) { form in
          VStack(alignment: .leading, spacing: 4) {
            Text(form.label).typeStyle(.meta).foregroundStyle(.mutedForeground)
            Text(form.symbol).typeStyle(.pageTitle.weight(.medium))
          }
          .accessibilityElement(children: .combine)
        }
      }
      Divider()
    }
  }
}

/// Main's `TextToRead`: a short text in the language with a question under it, or, with no question,
/// one word to make out by its signs. It's read at the learner's own pace and heard when they ask.
private struct LessonTextToRead: View {
  let text: String
  let asked: Bool
  let url: URL?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(text.keepingWordsWhole)
        .typeStyle(asked ? .lessonText : .letterReadout)
        .dynamicTypeSize(...DynamicTypeSize.accessibility5)
        .accessibilityAddTraits(asked ? [] : .isHeader)

      if let url {
        HStack(spacing: 0) {
          LessonAudioButton(url: url, style: .inline, takesKey: true)
          LessonAudioButton(url: url, style: .inline, slow: true)
        }
        .padding(.leading, -8)
      }
    }
  }
}

private struct MultipleChoiceView: View {
  let step: LessonStep
  let exercise: LanguageExercise
  let context: LessonStepContext
  let part: LessonStepPart

  var body: some View {
    switch part {
    case .screen:
      if let text = exercise.content.context {
        LessonTextToRead(
          text: text, asked: exercise.content.question != nil, url: exercise.textAudio)
      }

      if let question = exercise.content.question {
        LessonAskedQuestion(step: step, text: question, part: part)
      }
    case .turn:
      if let question = exercise.content.question {
        LessonAskedQuestion(step: step, text: question, part: part)
      }
      options
    }
  }

  private var options: some View {
    LessonOptionList(
      options: (exercise.content.options ?? []).map {
        LessonOption(
          id: $0.id, text: $0.text,
          detail: $0.romanization.map { RichInline(text: AttributedString($0)) },
          isCorrect: $0.isCorrect)
      },
      selectedId: context.answer.flatMap {
        if case .multipleChoice(let id) = $0 { id } else { nil }
      },
      isChecked: context.result?.checked == true,
      pickedCorrect: context.result?.isCorrect,
      isLocked: context.isLocked
    ) { context.select(.multipleChoice(selectedOptionId: $0)) }
  }
}

extension LanguageExercise {
  /// Main's `definesWords`: a lesson in the learner's own language asks what a word means, since
  /// there's nothing to translate.
  static func asksForWord(in target: String?, readBy learner: String) -> LocalizedStringResource {
    let base = { (code: String) in Locale.Language(identifier: code).languageCode }
    return target.map(base) == base(learner)
      ? LocalizedStringResource("Which one means this?", table: "Player")
      : LocalizedStringResource("Translate", table: "Player")
  }
}

private struct TranslationView: View {
  @Environment(\.contentLocale) private var contentLocale
  @Environment(\.lessonAudio) private var audio
  @Environment(\.lessonLanguage) private var lessonLanguage

  let exercise: LanguageExercise
  let context: LessonStepContext
  let part: LessonStepPart
  let cantListen: Bool

  var body: some View {
    if let word = exercise.word {
      switch part {
      case .screen:
        Chip(
          Text(
            LanguageExercise.asksForWord(
              in: lessonLanguage, readBy: contentLocale.identifier(.bcp47))))
        LessonQuestionText(text: word.translation)
      case .turn:
        options(word)
      }
    }
  }

  private func options(_ word: LanguageExercise.Word) -> some View {
    LessonOptionList(
      options: exercise.translationOptions.map {
        LessonOption(
          id: $0.id, text: $0.word,
          detail: $0.romanization.map { RichInline(text: AttributedString($0)) },
          isCorrect: $0.id == word.id)
      },
      selectedId: context.answer.flatMap {
        if case .translation(let id) = $0 { id } else { nil }
      },
      isChecked: context.result?.checked == true,
      pickedCorrect: context.result?.isCorrect,
      isLocked: context.isLocked
    ) { id in
      context.select(.translation(selectedOptionId: id))
      audio.playWord(
        exercise.translationOptions.first { $0.id == id }?.audioUrl, cantListen: cantListen)
    }
  }
}

extension LessonAudio {
  @MainActor
  fileprivate func playWord(_ audioUrl: String?, cantListen: Bool) {
    guard !cantListen, let url = audioUrl.flatMap(URL.init(string:)) else { return }
    Task { await play(url) }
  }
}

/// Where the stage gives the turn spare height (one column), the bank sits at its bottom, so it
/// stays put while the answer grows.
struct LessonWordBank<Tiles: View>: View {
  @Environment(\.stacksContent) private var isStacked
  let isChecked: Bool
  /// Whether the tiles are in the language the lesson teaches, not the learner's own.
  let isTaught: Bool
  @ViewBuilder let tiles: Tiles

  var body: some View {
    if !isChecked || !isStacked {
      FlowLayout(spacing: 8) {
        tiles
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text("Word bank", tableName: "Player"))
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
      .runsAsTaught(isTaught)
    }
  }
}

extension LanguageExercise.WordOption {
  fileprivate var label: String { tileWord ?? word }
}

/// Rows of words in the language a lesson teaches run the way it's read.
private struct TaughtDirection: ViewModifier {
  @Environment(\.lessonLanguage) private var lessonLanguage
  @Environment(\.layoutDirection) private var layoutDirection

  let isTaught: Bool

  private var direction: LayoutDirection {
    guard isTaught, let lessonLanguage else { return layoutDirection }
    return Locale.Language(identifier: lessonLanguage).isRightToLeft ? .rightToLeft : .leftToRight
  }

  func body(content: Content) -> some View {
    content.environment(\.layoutDirection, direction)
  }
}

extension View {
  fileprivate func runsAsTaught(_ isTaught: Bool = true) -> some View {
    modifier(TaughtDirection(isTaught: isTaught))
  }

  fileprivate func revealsAnswer(_ context: LessonStepContext) -> some View {
    background {
      if context.result != nil { Color.clear.scrollsIntoSightWhenShown().id(context.isLocked) }
    }
  }
}

/// A tile fills the first empty blank, and a filled blank empties on a tap.
private struct FillBlankView: View {
  @ActivityState("slots") private var picked: [Int?] = []

  private var placed: [Int?] { exercise.fillBlankOptions.slots(for: blanks, picked: picked) }

  let exercise: LanguageExercise
  let context: LessonStepContext

  private var segments: [String] {
    (exercise.content.template ?? "").components(separatedBy: "[BLANK]")
  }

  private var blanks: [String] {
    if case .fillBlank(let answers) = context.answer {
      return answers
    }

    return Array(repeating: "", count: max(segments.count - 1, 0))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      FlowLayout(spacing: 8, alignment: .firstTextBaseline) {
        ForEach(Array(segments.enumerated()), id: \.offset) { index, segment in
          let words = index > 0 ? Self.splitMark(segment).rest : segment
          if !words.isEmpty {
            sentencePart(words)
          }

          if index < blanks.count {
            let mark =
              segments.indices.contains(index + 1) ? Self.splitMark(segments[index + 1]).mark : ""
            if mark.isEmpty {
              blank(index)
            } else {
              HStack(alignment: .firstTextBaseline, spacing: 8) {
                blank(index)
                sentencePart(mark)
              }
            }
          }
        }
      }
      .runsAsTaught()

      if let reading = exercise.templateReading {
        Text(reading)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
    }
    .revealsAnswer(context)

    let slots = placed
    LessonWordBank(isChecked: context.isLocked && context.result != nil, isTaught: true) {
      ForEach(Array(exercise.fillBlankOptions.enumerated()), id: \.offset) { index, option in
        LessonWordTile(
          word: option.label, romanization: option.romanization,
          isUsed: slots.contains(index), isLocked: context.isLocked
        ) {
          fill(index)
        }
      }
    }
  }

  private func sentencePart(_ words: String) -> some View {
    Text(words.trimmingCharacters(in: .whitespaces))
      .typeStyle(.section.weight(.regular))
  }

  /// The closing punctuation right after a blank, which never starts a line without it.
  private static func splitMark(_ segment: String) -> (mark: String, rest: String) {
    let match = segment.prefixMatch(of: /\s*[\p{Pe}\p{Pf}.,:;?!…،؛؟۔]+(?=\s|$)/)
    let mark = match.map { String($0.output) } ?? ""
    return (mark, String(segment.dropFirst(mark.count)))
  }

  @ViewBuilder
  private func blank(_ index: Int) -> some View {
    let raw = blanks[index]
    let word = placed[index].map { exercise.fillBlankOptions[$0].label } ?? raw
    let isRight = context.result.map { _ in
      (exercise.content.answers ?? []).indices.contains(index)
        && exercise.content.answers?[index].lowercased() == raw.lowercased()
    }

    if let isRight, context.isLocked {
      blankWord(word, line: isRight ? .success : .destructive)
        .dipsOnMiss(!isRight)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          Text(
            "Blank \(index + 1): \(word)", tableName: "Player",
            comment: "A checked blank in a sentence")
        )
        .accessibilityValue(CheckedWord.verdict(isRight: isRight))
    } else {
      Button {
        var answers = blanks
        answers[index] = ""
        picked = placed
        picked[index] = nil
        context.select(answers.allSatisfy(\.isEmpty) ? nil : .fillBlank(userAnswers: answers))
      } label: {
        blankWord(word, line: isRight.map { $0 ? .success : .destructive } ?? .mutedForeground)
      }
      .buttonStyle(.plain)
      .dipsOnMiss(isRight == false)
      .disabled(context.isLocked || word.isEmpty)
      .accessibilityLabel(
        word.isEmpty
          ? Text(
            "Blank \(index + 1)", tableName: "Player",
            comment:
              "The numbered gap in a fill-in-the-blank sentence, read by screen readers.")
          : Text(
            "Blank \(index + 1): \(word). Remove.", tableName: "Player",
            comment:
              "The numbered gap in a fill-in-the-blank sentence, read by screen readers. {item} is the word placed in it."
          )
      )
      .accessibilityValue(isRight.map { CheckedWord.verdict(isRight: $0) } ?? Text(verbatim: ""))
    }
  }

  private func blankWord(_ word: String, line: Color) -> some View {
    Text(word.isEmpty ? "      " : word)
      .typeStyle(.section.weight(.medium))
      .padding(.horizontal, 6)
      .overlay(alignment: .bottom) {
        Rectangle().frame(height: 2).foregroundStyle(line)
      }
  }

  private func fill(_ index: Int) {
    var answers = blanks

    guard let empty = answers.firstIndex(of: "") else {
      return
    }

    picked = placed
    picked[empty] = index
    answers[empty] = exercise.fillBlankOptions[index].word
    context.select(.fillBlank(userAnswers: answers))
  }
}

struct ArrangeWordsView: View {
  private enum WordFocus: Hashable {
    case placed(Int)
    case tile(Int)
  }

  /// A placed word held after a long press, in the row's space: the word, the place it would take,
  /// its middle when it lifted and how far the finger has moved it since. It aims at the places the
  /// words had when it lifted, as main's drag does, so the words making room never move the target
  /// from under the finger.
  private struct WordDrag {
    let from: Int
    var to: Int
    let middle: CGPoint
    var moved = CGSize.zero
    let places: [Int: CGRect]

    var center: CGPoint { CGPoint(x: middle.x + moved.width, y: middle.y + moved.height) }

    var nearest: Int {
      places.min { distance($0.value) < distance($1.value) }?.key ?? to
    }

    private func distance(_ place: CGRect) -> CGFloat {
      hypot(place.midX - center.x, place.midY - center.y)
    }
  }

  /// A placed word keeps its view by the tile it came from, so dropping it in its new place
  /// moves no other word.
  private struct PlacedTile: Hashable {
    let position: Int
    let id: Int
  }

  private nonisolated static let row = "arrangedWords"

  @Environment(\.lessonAudio) private var audio
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @AccessibilityFocusState private var focus: WordFocus?
  @ActivityState("slots") private var picked: [Int?] = []
  @Environment(LessonPromptAudio.self) private var prompt
  /// Where each placed word is, by its `PlacedTile.id`.
  @State private var places: [Int: CGRect] = [:]
  @State private var drag: WordDrag?
  /// A press that lifted a word ends as a drop, so its release never also takes the word back.
  @State private var dropped = false
  @GestureState private var isHolding = false

  let exercise: LanguageExercise
  let context: LessonStepContext
  let part: LessonStepPart
  @Binding var cantListen: Bool

  private var isListening: Bool { exercise.kind == .listening }
  private var isReply: Bool { exercise.kind == .reply }

  private var arranged: [String] {
    switch context.answer {
    case .reading(let words), .reply(let words), .listening(let words): words
    default: []
    }
  }

  private var slots: [Int?] {
    exercise.wordBankOptions.slots(for: arranged, picked: picked)
  }

  var body: some View {
    if let sentence = exercise.sentence {
      switch part {
      case .screen: screen(sentence)
      case .turn: turn
      }
    }
  }

  @ViewBuilder
  private func screen(_ sentence: LanguageExercise.Sentence) -> some View {
    if isReply {
      ReplyPrompt(exercise: exercise)
    } else if isListening {
      ClosingColumn(spacing: 12) {
        if exercise.promptAudio(cantListen: cantListen) != nil || sentence.readsItself {
          Text(
            "What do you hear?", tableName: "Player"
          )
          .typeStyle(.question)
          .accessibilityAddTraits(.isHeader)

          if let url = exercise.promptAudio(cantListen: cantListen) {
            LessonPromptControls(url: url)
            if prompt.failed == url {
              if sentence.readsItself {
                AudioFailedNote()
                  .frame(maxWidth: .infinity, alignment: .leading)
              } else {
                let intro = String(
                  localized: "Here’s what it says:", table: "Player",
                  comment: "Introduces the sentence when the listening clip fails")
                VStack(alignment: .leading, spacing: 4) {
                  Text([AudioFailedNote.message, intro].joinedSentences())
                    .typeStyle(.note)
                    .foregroundStyle(.mutedForeground)
                  Text(sentence.sentence.keepingWordsWhole)
                    .typeStyle(.body)
                }
              }
              Button {
                prompt.toggle(url, slow: false, audio: audio)
              } label: {
                Text("Play again", tableName: "Player")
              }
              .buttonStyle(.outline)
              .disabled(prompt.isPlaying(url))
            }
          }
        } else {
          VStack(alignment: .leading, spacing: 8) {
            LessonQuestionText(text: sentence.sentence)
              .accessibilityLabel(Self.toTranslate(sentence.sentence))
            if let romanization = sentence.romanization {
              Text(romanization).foregroundStyle(.mutedForeground)
            }
          }
        }
      }
      .lessonAnswerOption(
        exercise.promptAudio == nil ? nil : (cantListen ? .listen : .stopListening)
      ) {
        cantListen.toggle()
      }
    } else {
      ReadingPromptText(
        sentence: sentence.translation, words: exercise.readingPromptWords)
    }
  }

  /// The screen shows what to do without a word for it, so only VoiceOver says it.
  fileprivate static func toTranslate(_ sentence: String) -> String {
    let prompt = PromptText.stripWrappingQuotes(sentence)
    return "\(String(localized: "Translate", table: "Player"))\n\(prompt)"
  }

  /// A checked row's marks; a verdict the server couldn't give leaves each tile plain, as main's.
  private var marks: [Bool?]? {
    guard let result = context.result else { return nil }
    return LessonGrading.arrangedWordMarks(arranged, exercise: exercise, result: result)
      ?? Array(repeating: nil, count: arranged.count)
  }

  @ViewBuilder
  private var turn: some View {
    let slots = self.slots
    let arranged = self.arranged
    let marks = self.marks
    let row = FlowLayout(spacing: 8) {
      if arranged.isEmpty {
        emptyTile
      }
      ForEach(shownTiles(slots), id: \.id) { tile in
        let position = tile.position
        if context.isLocked {
          placedTile(position, slots: slots, marks: marks)
        } else {
          Group {
            if drag?.from == position {
              liftedWord(position, slots: slots, marks: marks)
                .opacity(0.3)
            } else {
              placedTile(position, slots: slots, marks: marks)
            }
          }
          .onGeometryChange(for: CGRect.self) {
            $0.frame(in: .named(Self.row))
          } action: {
            places[tile.id] = $0
          }
          .simultaneousGesture(reorder(position), isEnabled: arranged.count > 1)
          .accessibilityActions {
            if position > 0 {
              Button {
                move(from: position, to: position - 1)
              } label: {
                Text(
                  "Move earlier", tableName: "Player",
                  comment: "VoiceOver action that moves a placed word one place earlier")
              }
            }
            if position < arranged.count - 1 {
              Button {
                move(from: position, to: position + 1)
              } label: {
                Text(
                  "Move later", tableName: "Player",
                  comment: "VoiceOver action that moves a placed word one place later")
              }
            }
          }
        }
      }
    }
    .frame(maxWidth: .infinity, minHeight: 52, alignment: .topLeading)
    .coordinateSpace(.named(Self.row))
    .overlay(alignment: .topLeading) {
      if let drag, arranged.indices.contains(drag.from) {
        liftedWord(drag.from, slots: slots, marks: marks)
          .background(.boxBackground, in: .rect(cornerRadius: Radius.lg))
          .shadow(color: .black.opacity(0.1), radius: 8, y: 6)
          .position(drag.center)
          // The finger and the places are measured from the left in either direction.
          .environment(\.layoutDirection, .leftToRight)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
    }
    .zIndex(drag == nil ? 0 : 1)
    .sensoryFeedback(.selection, trigger: drag?.from) { _, from in from != nil }
    .onChange(of: isHolding) { _, isHolding in
      if !isHolding {
        drag = nil
        dropped = false
      }
    }
    // The hint is the interface's, so only placed words flow the way the lesson's language reads.
    .runsAsTaught(!arranged.isEmpty && !isListening)
    .padding(.bottom, 12)
    .overlay(alignment: .bottom) { RowDivider() }
    .revealsAnswer(context)

    if isReply {
      VStack(alignment: .leading, spacing: 8) {
        Text(exercise.content.cue ?? "")
          .typeStyle(.body.weight(.medium))
        row
      }
    } else {
      row
    }

    LessonWordBank(isChecked: context.isLocked && context.result != nil, isTaught: !isListening) {
      ForEach(exercise.wordBankOptions.indices, id: \.self) { index in
        let option = exercise.wordBankOptions[index]

        LessonWordTile(
          word: option.label, romanization: option.romanization,
          isUsed: slots.contains(index), isLocked: context.isLocked
        ) {
          picked = slots + [index]
          set(arranged + [option.word])
          audio.playWord(option.audioUrl, cantListen: cantListen)
        }
        .accessibilityFocused($focus, equals: .tile(index))
      }
    }
  }

  /// A tile nobody sees, so the row is its full height before a word lands in it.
  private var emptyTile: some View {
    let romanized = exercise.wordBankOptions.contains { $0.romanization != nil }

    return LessonWordLabel(word: " ", romanization: romanized ? " " : nil)
      .wordChipFace()
      .hidden()
      .overlay {
        if !context.isLocked {
          Color.clear
            .accessibilityElement()
            .accessibilityLabel(
              Text(
                "Pick words to build your answer", tableName: "Player",
                comment: "Hint in an empty answer made from word tiles"))
        }
      }
  }

  /// The placed words as they show: a held word's place moves to where it would land.
  private func shownTiles(_ slots: [Int?]) -> [PlacedTile] {
    var tiles = arranged.indices.map { PlacedTile(position: $0, id: slots[$0] ?? -1 - $0) }
    if let drag, tiles.indices.contains(drag.from), tiles.indices.contains(drag.to) {
      tiles.insert(tiles.remove(at: drag.from), at: drag.to)
    }
    return tiles
  }

  @ViewBuilder
  private func placedTile(_ position: Int, slots: [Int?], marks: [Bool?]?) -> some View {
    let option = slots[position].map { exercise.wordBankOptions[$0] }
    let word = option?.label ?? arranged[position]

    if let marks {
      let tile = CheckedWord(
        word: word, romanization: option?.romanization, isRight: marks[position])
      if context.isLocked {
        tile
      } else {
        Button {
          tap(position)
        } label: {
          tile
        }
        .buttonStyle(.plain)
        .accessibilityLabel(placedWord(word, at: position))
        .accessibilityValue(marks[position].map(CheckedWord.verdict) ?? Text(verbatim: ""))
        .accessibilityFocused($focus, equals: .placed(position))
      }
    } else {
      Button {
        tap(position)
      } label: {
        LessonWordLabel(word: word, romanization: option?.romanization)
      }
      .wordChip()
      .tint(.primary)
      .disabled(context.isLocked)
      .accessibilityLabel(placedWord(word, at: position), isEnabled: !context.isLocked)
      .accessibilityFocused($focus, equals: .placed(position))
    }
  }

  /// A held word, drawn without its button, so letting go of it never also takes it back.
  private func liftedWord(_ position: Int, slots: [Int?], marks: [Bool?]?) -> some View {
    let option = slots[position].map { exercise.wordBankOptions[$0] }
    return CheckedWord(
      word: option?.label ?? arranged[position], romanization: option?.romanization,
      isRight: marks?[position] ?? nil)
  }

  /// Main's drag: a long press lifts a placed word, the others make room as it moves, and letting
  /// go puts it there.
  private func reorder(_ position: Int) -> some Gesture {
    LongPressGesture(minimumDuration: 0.2)
      .sequenced(before: DragGesture(minimumDistance: 0, coordinateSpace: .named(Self.row)))
      .updating($isHolding) { value, isHolding, _ in
        if case .second(true, _) = value { isHolding = true }
      }
      .onChanged { value in
        guard case .second(true, let moved) = value else { return }
        hold(position, at: moved)
      }
      .onEnded { _ in
        guard let drag else { return }
        self.drag = nil
        dropped = true
        if drag.to != drag.from { move(from: drag.from, to: drag.to) }
      }
  }

  private func tap(_ position: Int) {
    if !dropped && drag == nil { remove(at: position) }
  }

  private func hold(_ position: Int, at moved: DragGesture.Value?) {
    guard var held = drag else {
      let held = Dictionary(
        uniqueKeysWithValues: shownTiles(slots).compactMap { tile in
          places[tile.id].map { (tile.position, $0) }
        })
      guard let place = held[position] else { return }
      drag = WordDrag(
        from: position, to: position, middle: CGPoint(x: place.midX, y: place.midY),
        moved: moved?.translation ?? .zero, places: held)
      return
    }
    guard let moved else { return }
    held.moved = moved.translation
    let to = held.nearest
    drag = held
    if to != held.to {
      withAnimation(reduceMotion ? nil : .snappy(duration: 0.2)) { drag?.to = to }
    }
  }

  private func move(from: Int, to: Int) {
    guard arranged.indices.contains(from), arranged.indices.contains(to) else { return }
    var words = arranged
    words.insert(words.remove(at: from), at: to)
    var slots = self.slots
    slots.insert(slots.remove(at: from), at: to)
    picked = slots
    set(words)
    focus = .placed(to)
  }

  private func placedWord(_ word: String, at position: Int) -> Text {
    Text(
      "Position \(position + 1): \(word). Remove.", tableName: "Player",
      comment: "A word the learner can remove from the sentence, read by VoiceOver.")
  }

  /// The removed word's button goes away, so VoiceOver moves to the next placed word, else the
  /// previous one, else the tile that came back, as on main.
  private func remove(at position: Int) {
    var rest = arranged
    rest.remove(at: position)
    var slots = self.slots
    let removed = slots.remove(at: position)
    picked = slots
    set(rest)
    focus = rest.isEmpty ? removed.map(WordFocus.tile) : .placed(min(position, rest.count - 1))
  }

  private func set(_ words: [String]) {
    if words.isEmpty && !isListening {
      context.select(nil)
    } else if isReply {
      context.select(.reply(arrangedWords: words))
    } else {
      context.select(
        isListening ? .listening(arrangedWords: words) : .reading(arrangedWords: words))
    }
  }
}

private struct ReadingPromptText: View {
  @ScaledMetric(relativeTo: .title2) private var wordSpacing = 6
  @State private var shownHint: Int?

  let sentence: String
  let words: [LanguageExercise.ReadingPromptWord]

  var body: some View {
    let prompt = PromptText.stripWrappingQuotes(sentence)
    let hinted = words.indices.filter { words[$0].translation != nil }

    FlowLayout(spacing: prompt.contains(" ") ? wordSpacing : 0, alignment: .firstTextBaseline) {
      ForEach(words.indices, id: \.self) { index in
        if let translation = words[index].translation {
          HintedWord(word: words[index].word, translation: translation, isShown: shows(index))
        } else {
          Text(words[index].word)
        }
      }
    }
    .typeStyle(.question)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(ArrangeWordsView.toTranslate(sentence))
    .accessibilityAddTraits(.isHeader)
    .accessibilityActions {
      ForEach(hinted, id: \.self) { index in
        Button(words[index].word) { shownHint = index }
      }
    }
  }

  private func shows(_ index: Int) -> Binding<Bool> {
    Binding {
      shownHint == index
    } set: { isShown in
      if isShown {
        shownHint = index
      } else if shownHint == index {
        shownHint = nil
      }
    }
  }
}

/// A word or phrase whose meaning opens on a tap. With `presents` off, a view around it shows the
/// meaning with `meaningPopover`, as a conversation's line does above its bubble.
struct HintedWord: View {
  let word: String
  let translation: String
  @Binding var isShown: Bool
  var presents = true

  var body: some View {
    let button = Button {
      isShown = true
    } label: {
      Text(word)
        .textRenderer(DottedUnderline(word: word))
        .contentShape(.rect.inset(by: -8))
    }
    .buttonStyle(.plain)

    if presents {
      button.meaningPopover(translation, isPresented: $isShown)
    } else {
      button
    }
  }
}

extension View {
  /// Main's tooltip for a hinted word's meaning, opening below this view, or above it with
  /// `arrowEdge: .bottom`.
  func meaningPopover(
    _ translation: String, isPresented: Binding<Bool>, arrowEdge: Edge = .top
  ) -> some View {
    presentsPopover(isPresented: isPresented, arrowEdge: arrowEdge) {
      Text(translation)
        .typeStyle(.body.weight(.semibold))
        .foregroundStyle(.primary)
        .padding(.horizontal)
        .padding(.vertical, 10)
        .presentationCompactAdaptation(.popover)
        .zoonkStyles()
    }
  }
}

/// Main's dotted underline, under the letters on every line. The system's dot pattern leaves gaps
/// as wide as the space between two prompt words, so two hinted phrases side by side would read as
/// one, and the punctuation around a phrase ("por mês?") isn't part of what it translates.
private struct DottedUnderline: TextRenderer {
  let word: String

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    let characters = Array(word.utf16)
    let glyphsByLine = layout.map { line in line.flatMap { $0 } }
    let start = glyphsByLine.joined().flatMap(\.characterIndices).min()

    for (line, glyphs) in zip(layout, glyphsByLine) {
      let letters = glyphs.filter { glyph in
        glyph.characterIndices.contains { index in
          start.map { Self.isLetter(characters, at: $0.distance(to: index)) } ?? false
        }
      }

      if let minX = letters.map(\.typographicBounds.rect.minX).min(),
        let maxX = letters.map(\.typographicBounds.rect.maxX).max()
      {
        context.fill(
          Self.dots(from: minX, to: maxX, below: line.typographicBounds),
          with: .style(.foreground.opacity(0.5)))
      }

      context.draw(line)
    }
  }

  private static func isLetter(_ characters: [UInt16], at offset: Int) -> Bool {
    guard characters.indices.contains(offset), let scalar = Unicode.Scalar(characters[offset])
    else {
      return true
    }

    return CharacterSet.alphanumerics.contains(scalar)
  }

  private static func dots(
    from minX: CGFloat, to maxX: CGFloat, below line: Text.Layout.TypographicBounds
  ) -> Path {
    let size = line.descent * 0.35
    let top = line.origin.y + line.descent
    let width = maxX - minX
    let count = max(Int((width + size) / (size * 2)), 1)
    let step = count > 1 ? (width - size) / CGFloat(count - 1) : 0
    var dots = Path()

    for index in 0..<count {
      dots.addEllipse(
        in: CGRect(x: minX + CGFloat(index) * step, y: top, width: size, height: size))
    }

    return dots
  }
}

/// Not a disabled button, which would gray out the learner's checked answer.
private struct CheckedWord: View {
  let word: String
  let romanization: String?
  let isRight: Bool?

  private var tone: AnswerTone {
    guard let isRight else { return .idle }
    return isRight ? .right : .wrong
  }

  var body: some View {
    LessonWordLabel(word: word, romanization: romanization)
      .wordChipFace()
      .answerSurface(tone, cornerRadius: Radius.lg)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: word))
      .accessibilityValue(isRight.map { Self.verdict(isRight: $0) } ?? Text(verbatim: ""))
  }

  static func verdict(isRight: Bool) -> Text {
    isRight
      ? Text(
        "Correct", tableName: "Player",
        comment: "[word-status] VoiceOver: a checked word in its right place")
      : Text(
        "Incorrect", tableName: "Player")
  }
}

/// Main's `BoardMissesContext`: a match step's answer carries only how many wrong tries its board
/// had, so the board keeps the tries in the screen's work, where the verdict under it reads them.
enum MatchColumnsMisses {
  fileprivate static let key = "misses"

  @MainActor
  static func view(_ exercise: LanguageExercise, work: ActivityWork?) -> MatchMisses? {
    guard let misses: [MatchTry] = work?.value(key) else { return nil }

    let left = (exercise.content.pairs ?? []).map(\.left)
    let right = exercise.matchColumnsRightItems

    return MatchMisses(misses) { card in
      let cards = card.side == .left ? left : right
      return cards.indices.contains(card.index)
        ? RichInline(text: AttributedString(cards[card.index])) : nil
    }
  }
}

/// A right pair locks, a wrong one counts as a mistake; the last pair checks the step.
private struct MatchColumnsView: View {
  @ActivityState("picking") private var picking = MatchPicking()
  @ActivityState(MatchColumnsMisses.key) private var misses: [MatchTry] = []

  let exercise: LanguageExercise
  let context: LessonStepContext

  private var pairs: [LanguageExercise.Content.Pair] { exercise.content.pairs ?? [] }
  private var rightItems: [String] { exercise.matchColumnsRightItems }
  private var mistakes: Int { min(50, misses.count) }

  private var solution: [LessonAnswer.Pair] {
    pairs.map { LessonAnswer.Pair(left: $0.left, right: $0.right) }
  }

  private var matched: [LessonAnswer.Pair] {
    if context.result?.isSampleAnswer == true { return solution }
    if case .matchColumns(let pairs, _) = context.answer {
      return pairs
    }

    return []
  }

  private var board: MatchColumnsBoard {
    MatchColumnsBoard(
      pairs: solution,
      rightItems: rightItems, matched: matched)
  }

  private var isSolved: Bool { !pairs.isEmpty && matched.count == pairs.count }

  var body: some View {
    let board = self.board
    let places = board.places

    MatchBoard(
      leftCount: pairs.count, rightCount: rightItems.count,
      solvedRows: isSolved
        ? places.enumerated().compactMap { left, right in
          right.map { MatchTry(left: left, right: $0) }
        } : nil
    ) { ref in
      MatchEntry(
        state: state(of: ref, places: places),
        keyIndex: ref.side == .left ? ref.index : pairs.count + ref.index,
        action: context.isLocked ? nil : { tap(ref, board: board) }
      ) {
        Text(ref.side == .left ? pairs[ref.index].left : rightItems[ref.index])
      }
    }
    .activityPanel()
    .matchBoardFeedback($picking, locked: matched.count, isPlaying: !context.isLocked)
  }

  /// The left card of a matched card's pair.
  private func owner(of ref: MatchCardRef, places: [Int?]) -> Int? {
    switch ref.side {
    case .left: places[ref.index] == nil ? nil : ref.index
    case .right: places.firstIndex(of: ref.index)
    }
  }

  private func state(of ref: MatchCardRef, places: [Int?]) -> MatchEntryState {
    if context.result?.isSampleAnswer == true { return .idle }
    if let owner = owner(of: ref, places: places) {
      return isSolved
        ? .solved(missed: misses.contains { $0.left == owner })
        : picking.kept(ref, pair: owner + 1)
    }

    if picking.isMissed(ref) {
      return .wrong(picking.missCount)
    }

    return picking.selected == ref ? .selected : .idle
  }

  private func tap(_ ref: MatchCardRef, board: MatchColumnsBoard) {
    guard !(ref.side == .left ? board.matchedLeft : board.matchedRight).contains(ref.index),
      let (attempt, isRight) = picking.tap(
        ref,
        goesTogether: {
          board.isRight(
            LessonAnswer.Pair(left: pairs[$0.left].left, right: rightItems[$0.right]))
        })
    else {
      return
    }

    let pair = LessonAnswer.Pair(left: pairs[attempt.left].left, right: rightItems[attempt.right])

    if isRight {
      let answer = LessonAnswer.matchColumns(userPairs: matched + [pair], mistakes: mistakes)
      if matched.count + 1 == pairs.count {
        context.complete(answer)
      } else {
        context.select(answer)
      }
      announcePolitely(
        MatchAnnouncement.matched(
          pair.left, pair.right, matched: matched.count + 1, total: pairs.count))
    } else {
      misses.append(attempt)
      if !matched.isEmpty {
        context.select(.matchColumns(userPairs: matched, mistakes: mistakes))
      }
      announcePolitely(MatchAnnouncement.missed(pair.left, pair.right))
    }
  }
}
