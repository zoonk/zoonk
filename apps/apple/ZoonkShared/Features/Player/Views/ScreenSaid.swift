import SwiftUI

/// What a screen says, in order, as main's `ScreenWords`.
private struct ScreenWords {
  enum Voice {
    case app, lesson
    case learned(String)
  }

  let text: String
  var voice = Voice.lesson
  /// Part of the sentence the next words end, so there's no pause after it.
  var runsOn = false
}

extension View {
  /// Continue keeps VoiceOver's focus, so it hears what each new screen says from here.
  func saysScreens(of store: LessonPlayerStore) -> some View {
    modifier(ScreenSaid(store: store))
  }
}

private struct ScreenSaid: ViewModifier {
  private struct Turn: Equatable {
    let screen: String?
    let isPlaying: Bool
  }

  /// VoiceOver reads the button it's on again this long after its words change, over anything else.
  private static let buttonRead = Duration.seconds(1)

  @Environment(\.accessibilityVoiceOverEnabled) private var isVoiceOverOn
  @Environment(\.spokenAnswerRecording) private var recording
  /// Nil until the first screen, which VoiceOver meets as the lesson opens.
  @State private var entered: String?
  @State private var isUnsaid = false
  @State private var enteredIn: LessonPlayerState.Phase?

  let store: LessonPlayerStore

  private var screen: String? {
    guard let state = store.state, state.phase != .completed else { return nil }
    if case .refused = state.run { return nil }
    if state.phase == .map { return "map" }
    return state.currentStep.map {
      "\(state.position)/\($0.id)/\(state.practiceView == .bridge)"
    }
  }

  func body(content: Content) -> some View {
    // The screen's own sound is heard first.
    content.task(id: Turn(screen: screen, isPlaying: store.promptAudio.isPlaying)) {
      guard let screen else { return }
      if screen != entered {
        isUnsaid = entered != nil
        entered = screen
        enteredIn = store.state?.phase
        if isUnsaid, isVoiceOverOn { hush() }
      }
      guard isUnsaid, (try? await Task.sleep(for: Self.buttonRead)) != nil,
        !store.promptAudio.isPlaying
      else { return }
      isUnsaid = false
      // The microphone would hear it, and a verdict that came meanwhile matters more.
      if isVoiceOverOn, !store.isRecordingAnswer, store.state?.phase == enteredIn { say() }
    }
  }

  /// Cuts short the screen they left. VoiceOver names a lone space, and says nothing for two.
  private func hush() {
    AccessibilityNotification.Announcement("  ").post()
  }

  private func say() {
    guard let state = store.state?.showingAttemptInView(), let lesson = store.lesson,
      // A screen that's heard says its own words.
      state.currentStep?.isHeard != true
    else { return }
    let words =
      state.phase == .map
      ? [ScreenWords(text: String(localized: LessonMapView.name), voice: .app)]
        + (lesson.summary?.ideas ?? []).flatMap { lines($0.label, $0.text) }
      : state.currentStep.map { self.words(of: $0, in: state, lesson: lesson) } ?? []

    var announcement = words.reduce(into: AttributedString()) { said, part in
      var text = AttributedString(RichTextBlock.said(part.text, runsOn: part.runsOn))
      guard !text.characters.isEmpty else { return }
      switch part.voice {
      case .app: break
      case .lesson: text.languageIdentifier = lesson.language
      case .learned(let language): text.languageIdentifier = language
      }
      said += text + AttributedString(" ")
    }
    guard !announcement.characters.isEmpty else { return }
    announcement.accessibilitySpeechAnnouncementPriority = .low
    AccessibilityNotification.Announcement(announcement).post()
  }

  private func words(of step: LessonStep, in state: LessonPlayerState, lesson: PlayableLesson)
    -> [ScreenWords]
  {
    switch step.content {
    case .language(let exercise, _):
      return words(of: exercise, lesson: lesson)
    case .spokenAnswer(let content, let listening):
      let mode = step.spokenAnswerMode(
        canSpeak: recording.input != nil, cantTalk: store.cantTalkToday,
        cantListen: store.cantListenToday, comesBack: state.isSecondTry,
        answer: state.currentAnswer, heard: state.currentResult?.heard)
      if mode == .listen, let listening { return words(of: listening, lesson: lesson) }
      if mode == .build, let listening, let memory = content.fromMemory {
        return words(of: listening.building(memory), lesson: lesson)
      }
      guard content.fromMemory == nil else {
        return [ScreenWords(text: content.translation ?? content.prompt)]
      }
      return [ScreenWords(text: content.targetText, voice: .learned(content.language))]
        + lines(content.translation == content.targetText ? nil : content.translation)
    case .summary(let content):
      return [ScreenWords(text: String(localized: "Summary", table: "Player"), voice: .app)]
        + lines(content.ideas.map(\.text))
    case .activity(let content):
      return words(of: content, step: step, in: state)
    case .hook(let hook):
      return lines(hook.asksGuess ? asked(hook.question ?? "") : hook.text)
    case .explanation(let content):
      return content.tip.map { lines(content.title) + words(of: $0) } ?? words(of: content)
    case .workedExample(let content):
      let first = content.steps.first
      return lines(
        content.title, content.problem, first?.text,
        first?.math.map { LessonMath.typeset($0).said })
    case .check(let check):
      return lines(check.context, asked(check.question))
    case .typedAnswer(let typed):
      return lines(typed.context, asked(typed.question))
    case .unsupported:
      return []
    }
  }

  /// Each example is a line of its own in the language it teaches, as `GrammarTipSteps` draws it.
  private func words(of tip: GrammarTip) -> [ScreenWords] {
    let wrong = String(
      localized: "Wrong", table: "Player",
      comment:
        "[spoken-lead-in] A screen reader introduction to the wrong sentence a grammar tip crosses out, before its fix."
    )
    let correct = String(
      localized: "Correct version", table: "Player",
      comment:
        "[spoken-lead-in] A screen reader introduction to the fixed sentence under the wrong one."
    )

    return tip.steps.flatMap { step in
      let sentence = ScreenWords(text: step.sentence, voice: .learned(tip.language))
      let example =
        step.mistake.map {
          [
            ScreenWords(text: wrong, voice: .app),
            ScreenWords(text: $0, voice: .learned(tip.language)),
            ScreenWords(text: correct, voice: .app), sentence,
          ]
        } ?? [sentence]
      return lines(step.text) + example + lines(step.translation)
    }
  }

  private func words(of content: ExplanationContent) -> [ScreenWords] {
    switch content.drawn {
    case .attempt(let drawn): lines(content.title, drawn.text, drawn.ask)
    case .still(let drawn): lines(content.title, drawn.text)
    case .tool(let drawn): lines(content.title, drawn.text)
    case .uses(let drawn): lines(content.title, drawn.text)
    case .watch(let drawn): lines(content.title, drawn.text)
    case nil: lines(content.title, content.text)
    }
  }

  private func words(
    of content: ActivityStepContent, step: LessonStep, in state: LessonPlayerState
  ) -> [ScreenWords] {
    if state.practiceView == .bridge, let bridge = content.practice?.bridge {
      return lines(bridge.title, bridge.text)
    }
    // The set says each step as it comes, to a microphone that would hear this too.
    if content.tool is PlayFields { return [] }
    if let placing = store.placing(on: step) {
      let isSaidByAsk = placing.situations.contains { $0.ask == content.prompt }
      let asked = placing.inHand ?? placing.situations.last
      return lines(isSaidByAsk ? nil : content.prompt, asked?.text, asked?.ask)
    }
    return lines(
      content.problem(in: state.steps.values), asked(content.askedQuestion ?? content.prompt))
  }

  private func words(of exercise: LanguageExercise, lesson: PlayableLesson) -> [ScreenWords] {
    let content = exercise.content
    let language = lesson.targetLanguage ?? lesson.language
    let learned = { (text: String?) in
      [ScreenWords(text: text ?? "", voice: .learned(language))]
    }

    switch exercise.kind {
    case .alphabet:
      return learned(content.symbol) + lines(content.readingAid, content.pronunciation)
    case .fillBlank:
      return lines(content.question) + blanks(content.template ?? "", language: language)
    case .listening:
      let isHeard =
        exercise.promptAudio(cantListen: store.cantListenToday) != nil
        || exercise.sentence?.readsItself == true
      return isHeard
        ? [ScreenWords(text: String(localized: "What do you hear?", table: "Player"), voice: .app)]
        : [translate] + learned(exercise.sentence?.sentence)
    case .matchColumns:
      return content.question.map { lines($0) }
        ?? [ScreenWords(text: String(localized: "Match the pairs.", table: "Player"), voice: .app)]
    case .multipleChoice:
      return learned(content.context) + lines(content.question)
    case .reading:
      return [translate] + lines(exercise.sentence?.translation)
    case .reply:
      let theySay = String(
        localized: "They say:", table: "Player",
        comment:
          "[spoken-lead-in] Read by a screen reader before the other person's line in a lesson's conversation."
      )
      return lines(content.partner) + [ScreenWords(text: theySay, voice: .app)]
        + learned(content.thread?.last?.text) + lines(content.cue)
    case .translation:
      let asks = LanguageExercise.asksForWord(in: lesson.targetLanguage, readBy: lesson.language)
      return [ScreenWords(text: String(localized: asks), voice: .app)]
        + lines(exercise.word?.translation)
    case .vocabulary:
      return learned(exercise.word?.word) + lines(exercise.word?.translation)
    default:
      return []
    }
  }

  private func blanks(_ template: String, language: String) -> [ScreenWords] {
    let segments = template.components(separatedBy: "[BLANK]")
    return segments.enumerated().flatMap { index, segment in
      let words = ScreenWords(
        text: segment, voice: .learned(language), runsOn: index < segments.count - 1)
      guard index > 0 else { return [words] }
      let gap = String(
        localized: "Blank \(index)", table: "Player",
        comment: "The numbered gap in a fill-in-the-blank sentence, read by screen readers.")
      return [ScreenWords(text: gap, voice: .app, runsOn: true), words]
    }
  }

  private var translate: ScreenWords {
    ScreenWords(text: String(localized: "Translate", table: "Player"), voice: .app)
  }

  private func asked(_ question: String) -> String { LessonQuestionParts(question).question }

  private func lines(_ texts: String?...) -> [ScreenWords] { lines(texts.compactMap(\.self)) }

  private func lines(_ texts: [String]) -> [ScreenWords] { texts.map { ScreenWords(text: $0) } }
}

extension RichTextBlock {
  /// A text of several lines as VoiceOver should hear it. A table and a code block say what they
  /// are themselves, so they're left out, except a table with no words around it: its header says
  /// what it compares. A line with no punctuation at its end gets a pause.
  @MainActor
  fileprivate static func said(_ text: String, runsOn: Bool) -> String {
    let blocks = parse(text)
    let prose = blocks.flatMap { block -> [String] in
      switch block {
      case .paragraph(let lines): lines
      case .list(let items, let start):
        items.enumerated().map { index, item in
          start.map { "\($0 + index). \(item)" } ?? item
        }
      case .table, .code: []
      }
    }
    let lines =
      prose.isEmpty
      ? blocks.flatMap { block -> [String] in
        if case .table(let header, _, _) = block { header } else { [] }
      } : prose
    return
      lines
      .map { LessonRichText.spoken($0).trimmingCharacters(in: .whitespaces) }
      .filter { !$0.isEmpty }
      .map { runsOn || $0.last?.isPunctuation == true ? $0 : "\($0)." }
      .joined(separator: " ")
  }
}
