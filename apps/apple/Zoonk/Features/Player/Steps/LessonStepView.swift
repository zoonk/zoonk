import SwiftUI

extension LessonStep {
  var hasPassage: Bool {
    switch content {
    case .check(let check): check.context?.contains { !$0.isWhitespace } == true
    case .typedAnswer(let typed): typed.context?.contains { !$0.isWhitespace } == true
    case .language(let exercise, _) where exercise.kind == .multipleChoice:
      exercise.content.context?.contains { !$0.isWhitespace } == true
    default: false
    }
  }

  var reading: SpreadReading {
    SpreadReading(hasPassage: hasPassage, fillsPage: fillsPage)
  }

  /// Whether the screen's question comes with something to read or look at, what a lost picture
  /// showed included.
  var hasSupport: Bool {
    if image != nil || picture != nil || hasPassage { return true }

    return switch content {
    case .hook(let hook): hook.visual != nil
    case .check(let check): check.visual != nil
    case .typedAnswer(let typed): typed.visual != nil
    default: false
    }
  }

  private var hasPicture: Bool { image != nil || (imagePending && picture != nil) }

  private var fillsPage: Bool {
    if hasPicture { return true }

    return switch content {
    case .hook(let hook):
      hook.visual != nil || (hook.asksGuess && SpreadReading.isLong(hook.question))
    case .explanation(let content):
      content.visual != nil || content.explore != nil || content.drawn != nil
        || content.compare != nil
    case .workedExample(let content):
      content.visual != nil || SpreadReading.isLong(content.problem)
    case .check(let check):
      check.visual != nil || SpreadReading.isLong(check.context, check.question)
    case .typedAnswer(let typed):
      typed.visual != nil || SpreadReading.isLong(typed.context, typed.question)
    case .language(let exercise, _):
      SpreadReading.isLong(exercise.content.context, exercise.content.question)
    case .activity(let content): content.asksAboutCanvas
    case .spokenAnswer, .summary, .unsupported: false
    }
  }
}

enum LessonStepPart {
  case screen
  case turn
}

struct LessonStepView: View {
  @Environment(\.activityRenderers) private var activityRenderers

  let step: LessonStep
  let state: LessonPlayerState
  let store: LessonPlayerStore
  let part: LessonStepPart

  var body: some View {
    content
      .environment(store.work(for: step.id, round: state.rounds[step.id] ?? 0))
      .environment(
        \.highlightsLessonTerms,
        (step.isExplaining || step.drawnOpening != nil) && store.lesson?.targetLanguage == nil
      )
      .environment(\.lessonLanguage, store.lesson?.targetLanguage)
      .environment(
        \.contentLocale, store.lesson.map { formattingLocale($0.language) } ?? .appLanguage)
  }

  @ViewBuilder
  private var content: some View {
    switch step.content {
    case .hook(let content):
      HookStepView(
        step: step, content: content, context: context, part: part,
        openingMap: store.lesson?.openingMap, lessonTitle: store.lesson?.title)
    case .explanation(let content):
      if let drawn = content.drawn {
        DrawnExplanationView(
          drawn: drawn, title: content.title, player: store.drawnPlayer(for: step), part: part,
          soundsEnabled: store.soundsEnabled, explore: content.explore,
          ownExample: store.exampleLines[step.id],
          isWatched: state.hasPlayed(step.id)
        ) { store.played(step) }
      } else if let applied = store.appliedFigure(for: step.id) {
        ExplanationStepView(step: step, content: content, part: part, applied: applied)
          .environment(store.work(for: applied.changeId, round: 0))
          .id(applied.changeId)
      } else {
        ExplanationStepView(step: step, content: content, part: part) { store.continueLesson() }
      }
    case .workedExample(let content):
      WorkedExampleStepView(
        step: step, content: content, shown: state.revealed[step.id] ?? 1, part: part)
    case .activity(let content) where content.drawn != nil:
      if let stage = store.drawing, let board = content.drawn,
        let fields = try? content.fields(as: CategorizeFields.self),
        let placing = store.placing(on: step)
      {
        DrawnBoardView(
          stage: stage, board: board, fields: fields, prompt: content.prompt, placing: placing,
          part: part
        ) { store.place(on: $0, in: step) }
      }
    case .check, .typedAnswer, .spokenAnswer, .activity, .language:
      LessonQuestionStepView(
        step: step, context: context, part: part,
        cantTalk: Binding(get: { store.cantTalkToday }, set: { store.cantTalkToday = $0 }),
        cantListen: Binding(get: { store.cantListenToday }, set: { store.cantListenToday = $0 }),
        waitForRun: { await store.ensureRunForAnswer() },
        studySessionId: { store.studySessionId },
        openedRunId: { store.openedRun(on: step.id) })
      if part == .turn, step.kind == .check || step.kind == .typedAnswer {
        ExplainFirstButton(state: state, store: store)
      }
    case .summary(let content):
      if part == .screen { SummaryStepView(content: content) }
    case .unsupported:
      if part == .screen {
        VStack(alignment: .leading, spacing: 24) {
          UnsupportedStepMessage(
            line: Text(
              "It won’t count against you.", tableName: "Player",
              comment:
                "Under the title of a lesson screen the installed app can't show: skipping it with Continue isn't a mistake."
            ))
          UpdateOffer()
            .buttonStyle(.outline)
            .controlSize(.large)
        }
      }
    }
  }

  private var context: LessonStepContext {
    LessonStepContext(
      problem: step.handsOn?.problem(in: state.steps.values),
      practiceView: state.practiceView,
      lessonId: state.lessonId,
      answer: state.answers[step.id],
      result: state.results[step.id]
        ?? (step.id == state.currentStep?.id && step.handsOn == nil ? state.missedTry : nil),
      missed: step.id == state.currentStep?.id && step.handsOn != nil && state.missedTry != nil,
      isLocked: state.phase != .playing,
      opensKeyboard: state.notice == nil,
      waitsForPicture: step.isRequiredPictureDrawing(openedAt: store.openedAt),
      isHelped: state.helped.contains(step.id),
      comesBack: step.id == state.currentStep?.id && state.isSecondTry,
      select: { store.select($0) },
      showLine: { store.usedHint(on: step.id) },
      resolveSpoken: { store.resolveSpoken($0, stepId: step.id) },
      check: state.phase == .playing
        && step.canCheck(state.answers[step.id], openedAt: store.openedAt) ? check : nil,
      complete: { answer in
        store.select(answer)
        check()
      })
  }

  private func check() {
    let grade = activityRenderers.grade(for: step)
    Task { await store.check(gradeActivity: grade) }
  }
}

struct LessonQuestionStepView: View {
  let step: LessonStep
  let context: LessonStepContext
  let part: LessonStepPart
  @Binding var cantTalk: Bool
  @Binding var cantListen: Bool
  var waitForRun: @MainActor () async -> Bool = { true }
  var studySessionId: @MainActor () -> String? = { nil }
  var openedRunId: @MainActor () -> String? = { nil }
  var mistake: SpokenMistakeTarget? = nil
  var onPracticeGraded: (@MainActor (Components.Schemas.MistakePracticeFeedback) -> Void)? = nil
  var onCheckingChanged: (@MainActor (Bool) -> Void)? = nil

  var body: some View {
    content.transformPreference(LessonAnswerOptionKey.self) { value in
      if context.isLocked { value = [] }
    }
  }

  @ViewBuilder
  private var content: some View {
    switch step.content {
    case .check(let content):
      CheckStepView(step: step, content: content, context: context, part: part)
    case .typedAnswer(let content):
      TypedAnswerStepView(step: step, content: content, context: context, part: part)
    case .spokenAnswer(let content, let listening):
      SpokenAnswerStepView(
        step: step, content: content, listening: listening, context: context,
        cantTalk: $cantTalk, cantListen: $cantListen,
        waitForRun: waitForRun, studySessionId: studySessionId, openedRunId: openedRunId,
        part: part, mistake: mistake,
        onPracticeGraded: onPracticeGraded, onCheckingChanged: onCheckingChanged)
    case .activity(let content):
      ActivityStepView(step: step, content: content, context: context, part: part)
    case .language(let exercise, let hints):
      LanguageStepView(
        step: step, exercise: exercise, wordHints: hints, context: context, part: part,
        cantListen: $cantListen)
    default: EmptyView()
    }
  }
}

struct LessonStepContext {
  /// What the learner has to know to work on this screen's tool.
  var problem: String? = nil
  var practiceView: LessonPlace.PracticeView? = nil
  let lessonId: String
  let answer: LessonAnswer?
  let result: LessonStepResult?
  /// The last try on this screen's tool isn't it, and the learner goes on from it.
  var missed = false
  let isLocked: Bool
  /// A written answer's field takes focus as its screen opens, unless a notice shows over the
  /// screen: the rising keyboard would scroll it away before the learner reads it.
  var opensKeyboard = true
  /// Picks wait while the numbered picture the question is about is still being drawn, as on main.
  let waitsForPicture: Bool
  /// The learner asked to see the line they were to say from memory.
  var isHelped = false
  /// The learner missed this screen earlier in the lesson, and it's asked again.
  var comesBack = false
  let select: @MainActor (LessonAnswer?) -> Void
  var showLine: @MainActor () -> Void = {}
  let resolveSpoken: @MainActor (SpokenAnswerVerdict) -> Void
  /// The main button's check, or nil while that button is disabled.
  let check: (@MainActor () -> Void)?
  /// Selects a finished answer and checks it once, as a match board does on its last pair. A
  /// failed check waits for the learner's Retry.
  let complete: @MainActor (LessonAnswer) -> Void
}

private struct HookStepView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit

  let step: LessonStep
  let content: HookContent
  let context: LessonStepContext
  let part: LessonStepPart
  let openingMap: LessonSummary?
  let lessonTitle: String?
  /// A map that comes while the scene is read shows from the next visit, so the scene doesn't move.
  @State private var showsOpeningMap: Bool

  init(
    step: LessonStep, content: HookContent, context: LessonStepContext, part: LessonStepPart,
    openingMap: LessonSummary?, lessonTitle: String?
  ) {
    self.step = step
    self.content = content
    self.context = context
    self.part = part
    self.openingMap = openingMap
    self.lessonTitle = lessonTitle
    _showsOpeningMap = State(initialValue: openingMap != nil)
  }

  var body: some View {
    switch part {
    case .screen: screen
    case .turn: turn
    }
  }

  @ViewBuilder
  private var screen: some View {
    if content.asksGuess, let question = content.question {
      Chip(
        Text(
          "Just a guess, it doesn’t count", tableName: "Player",
          comment:
            "Chip above the lesson's guess, which the learner answers after the opening scene and the first explanation. Guesses are never scored."
        ),
        systemImage: "dice")
      StepMedia(step: step, visual: content.visual, asks: true, opens: true)
      LessonAskedQuestion(step: step, text: question, part: part)
    } else {
      if !isPaneSplit {
        StepMedia(step: step, visual: nil, hero: true)
      }

      if let opening = content.drawn {
        DrawnOpeningPictures(opening: opening)

        VStack(alignment: .leading, spacing: 12) {
          if let lessonTitle {
            Text(verbatim: lessonTitle)
              .typeStyle(.pageTitle)
              .foregroundStyle(Color(.foreground))
              .fixedSize(horizontal: false, vertical: true)
              .accessibilityAddTraits(.isHeader)
          }
          text
        }
      } else {
        text
      }

      if !isPaneSplit, let visual = content.visual {
        LessonVisualView(visual: visual)
      }

      if showsOpeningMap, let openingMap {
        LessonOpeningMap(summary: openingMap)
      }
    }
  }

  private var text: some View {
    LessonTextBlocks(content.text ?? "")
      .typeStyle(.lessonText)
  }

  @ViewBuilder
  private var turn: some View {
    if content.asksGuess, let options = content.options {
      if let question = content.question {
        LessonAskedQuestion(step: step, text: question, part: part)
      }
      LessonOptionList(
        options: options.map {
          LessonOption(
            id: $0.id, text: $0.text, isCorrect: $0.isCorrect, pictureAlt: $0.picture?.alt,
            picture: step.optionPictures[$0.id])
        },
        selectedId: context.answer.flatMap { if case .hookGuess(let id) = $0 { id } else { nil } },
        isChecked: context.result?.checked == true,
        pickedCorrect: context.result?.isCorrect,
        isLocked: context.isLocked || context.waitsForPicture,
        isGuess: true,
        picturesPending: step.imagePending
      ) { context.select(.hookGuess(optionId: $0)) }
    } else if isPaneSplit {
      StepMedia(step: step, visual: content.visual, hero: true)
    }
  }
}

/// It leads with its picture and follows its text with its chart or map, as main's read screens do;
/// a spread has both on the facing page.
struct ExplanationStepView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit

  let step: LessonStep
  let content: ExplanationContent
  let part: LessonStepPart
  var applied: Components.Schemas.AppliedFigure?
  /// What pressing the ringed part of a product's picture does.
  var goOn: () -> Void = {}
  @Environment(\.lessonPageHeight) private var pageHeight

  var body: some View {
    switch part {
    case .screen:
      if !isPaneSplit {
        if let applied {
          LessonFigureView(content: applied.content)
        } else {
          picture
        }
      }

      if let tip = content.tip {
        VStack(alignment: .leading, spacing: 8) {
          if let title = content.title {
            LessonStepHeading(title: title)
          }

          GrammarTipSteps(tip: tip)
        }
      } else {
        LessonScreenText(title: content.title, text: content.text, marks: step.marks)
          .typeStyle(.lessonText)
      }

      if !isPaneSplit, applied == nil {
        if let visual = content.visual { LessonVisualView(visual: visual) }
        product
      }
    case .turn:
      if let applied {
        if isPaneSplit { LessonFigureView(content: applied.content) }
      } else {
        if isPaneSplit {
          picture
          if let visual = content.visual { LessonVisualView(visual: visual) }
          product
        }
        if let explore = content.explore {
          LessonFigureView(content: explore)
        }
      }
    }
  }

  @ViewBuilder private var picture: some View {
    if let product = step.productPicture(press: goOn) {
      product
        .pictureFrame(aspectRatio: product.aspectRatio, maxHeight: pageHeight * 0.68)
    } else {
      StepMedia(step: step, visual: nil, hero: true)
    }
  }

  /// A company's team course shows its product here too, and its lesson still ends with Continue.
  @ViewBuilder private var product: some View {
    if let compare = content.compare { WaysCompared(compare: compare) }
    if let action = content.action { ProductActionButton(action: action).buttonStyle(.outline) }
  }
}

/// The problem with its picture or chart, then its steps. On a spread the steps unfold on the
/// learner's page, right above the button that shows the next one.
struct WorkedExampleStepView: View {
  @Environment(\.isPaneSplit) private var isPaneSplit

  let step: LessonStep
  let content: WorkedExampleContent
  let shown: Int
  let part: LessonStepPart

  var body: some View {
    switch part {
    case .screen:
      problem

      if !isPaneSplit {
        solution
      }
    case .turn:
      if isPaneSplit {
        solution
      }
    }
  }

  @ViewBuilder
  private var problem: some View {
    Chip(
      Text("Worked example", tableName: "Player"),
      systemImage: "list.number")

    LessonScreenText(title: content.title, text: content.problem, marks: step.marks)
      .typeStyle(.lessonText)
    StepMedia(step: step, visual: content.visual)
  }

  @ViewBuilder
  private var solution: some View {
    NumberedRows(Array(content.steps.prefix(shown)), divided: false) { solved in
      LessonTextBlocks(solved.text)
      if let math = solved.math {
        DisplayFormula(inline: LessonMath.typeset(math))
      }
    }
    .announcesStatus(newestStep)

    if shown >= content.steps.count {
      VStack(alignment: .leading, spacing: 4) {
        Text("Result", tableName: "Player")
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)
        LessonTextBlocks(content.result)
          .typeStyle(.lessonText)
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .panel()
    }
  }

  /// The step "Next step" just added; the first one is there as the screen opens.
  private var newestStep: String? {
    guard shown > 1, content.steps.indices.contains(shown - 1) else {
      return nil
    }

    let step = content.steps[shown - 1]
    return [LessonRichText.spoken(step.text), step.math.map { LessonMath.typeset($0).said }]
      .compactMap(\.self).joinedSentences()
  }
}

private struct CheckStepView: View {
  let step: LessonStep
  let content: CheckContent
  let context: LessonStepContext
  let part: LessonStepPart

  var body: some View {
    switch part {
    case .screen:
      StepMedia(step: step, visual: nil, asks: true)

      if let context = content.context {
        LessonContextText(context)
      }

      if let visual = content.visual {
        LessonVisualView(visual: visual, isQuestion: true)
      }

      LessonAskedQuestion(step: step, text: content.question, part: part)
    case .turn:
      LessonAskedQuestion(step: step, text: content.question, part: part)
      LessonOptionList(
        options: content.options.map {
          LessonOption(
            id: $0.id, text: $0.text, isCorrect: $0.isCorrect, pictureAlt: $0.picture?.alt,
            picture: step.optionPictures[$0.id])
        },
        selectedId: context.answer.flatMap { if case .check(let id) = $0 { id } else { nil } },
        isChecked: context.result?.checked == true,
        pickedCorrect: context.result?.isCorrect,
        isLocked: context.isLocked || context.waitsForPicture,
        picturesPending: step.imagePending
      ) { context.select(.check(optionId: $0)) }
    }
  }
}

private struct TypedAnswerStepView: View {
  let step: LessonStep
  let content: TypedAnswerContent
  let context: LessonStepContext
  let part: LessonStepPart
  @FocusState private var isFocused: Bool

  var body: some View {
    switch part {
    case .screen:
      if content.isOwnWords {
        Chip(
          Text(
            "In your own words", tableName: "Player"),
          systemImage: "pencil.line")
      }

      if let context = content.context {
        LessonContextText(context)
      }

      if let visual = content.visual {
        LessonVisualView(visual: visual, isQuestion: true)
      }

      LessonAskedQuestion(step: step, text: content.question, part: part)
    case .turn:
      LessonAskedQuestion(step: step, text: content.question, part: part)
      if let result = context.result, result.isSampleAnswer, let sample = result.correctAnswer {
        if sample.count > ShownVerdict.answerLength {
          LessonRichText(sample)
            .typeStyle(.reading)
        }
      } else {
        let question = LessonQuestionParts(content.question).question

        LessonAnswerField(
          label: question.isEmpty ? nil : Text(verbatim: LessonRichText.spoken(question)),
          text: context.answer?.text ?? "",
          isLocked: context.isLocked,
          isNumber: content.isNumberAnswer,
          isFocused: $isFocused,
          check: context.check
        ) { context.select($0.isEmpty ? nil : .typedAnswer(text: $0)) }
        .onAppear { isFocused = !context.isLocked && context.opensKeyboard }
      }
    }
  }
}

struct LessonAnswerField: View {
  /// Without one, VoiceOver reads the placeholder, as a browser names main's field.
  let label: Text?
  let text: String
  let isLocked: Bool
  var isNumber = false
  var isFocused: FocusState<Bool>.Binding
  let check: (@MainActor () -> Void)?
  let onChange: @MainActor (String) -> Void
  @Environment(\.lessonLanguage) private var lessonLanguage
  @Environment(\.horizontalSizeClass) private var sizeClass

  private static let answerLimit = 1000
  private var textStyle: TypeStyle { sizeClass == .regular ? .wideAnswer : .reading }

  private var prompt: Text {
    if isNumber {
      return Text("Your answer", tableName: "Player")
    }

    guard let lessonLanguage else {
      return Text("Write your answer", tableName: "Player")
    }

    return Text(
      "Write in \(Locale.appLanguage.languageName(lessonLanguage))", tableName: "Player",
      comment:
        "Asks a language learner to write a line, in the same tone as “Write your answer”. The placeholder is the language they're learning."
    )
  }

  var body: some View {
    field
      // The learner's keyboard may speak another language, whose corrections rewrite right words,
      // and SwiftUI can't pick the keyboard's language.
      .autocorrectionDisabled(lessonLanguage != nil)
      .submitLabel(.done)
      .focused(isFocused)
      .modifier(PracticeFieldFocus())
      .disabled(isLocked)
      .typeStyle(isNumber ? textStyle.monospacedDigit() : textStyle)
      .fieldBorder(isFocused: isFocused.wrappedValue, minHeight: isNumber ? 48 : 40)
      // The lesson scrolls to the field's layout bounds, which omit its outer focus ring.
      .padding(.bottom, 4)
  }

  @ViewBuilder
  private var field: some View {
    let answer = Binding(get: { text }, set: onChange)

    if isNumber {
      FittedTextInput(text: answer, limit: Self.answerLimit) { text, selection in
        LabeledTextField(text: text, selection: selection, prompt: prompt) {
          label ?? prompt
        }
        .keyboardType(.numbersAndPunctuation)
        .onSubmit(submit)
      }
    } else {
      MultilineTextField(
        text: answer, limit: Self.answerLimit, lines: 4...8, prompt: prompt,
        label: label ?? prompt, returnKey: .done, onSubmit: submit
      )
    }
  }

  private func submit() {
    isFocused.wrappedValue = false
    check?()
  }
}

private struct SpokenAnswerStepView: View {
  @Environment(\.spokenAnswerRecording) private var recording
  @Environment(RecordInBar.self) private var recordInBar: RecordInBar?
  @FocusState private var isFocused: Bool

  let step: LessonStep
  let content: SpokenAnswerContent
  let listening: LanguageExercise?
  let context: LessonStepContext
  @Binding var cantTalk: Bool
  @Binding var cantListen: Bool
  let waitForRun: @MainActor () async -> Bool
  let studySessionId: @MainActor () -> String?
  let openedRunId: @MainActor () -> String?
  let part: LessonStepPart
  var mistake: SpokenMistakeTarget? = nil
  var onPracticeGraded: (@MainActor (Components.Schemas.MistakePracticeFeedback) -> Void)? = nil
  var onCheckingChanged: (@MainActor (Bool) -> Void)? = nil

  private var mode: SpokenAnswerMode {
    step.spokenAnswerMode(
      canSpeak: recording.input != nil, cantTalk: cantTalk, cantListen: cantListen,
      comesBack: context.comesBack, answer: context.answer, heard: context.result?.heard)
      ?? .cantAnswer
  }

  var body: some View {
    if mode == .listen, let listening {
      ArrangeWordsView(
        exercise: listening, context: context, part: part, cantListen: $cantListen
      )
      .lessonAnswerOption(part == .screen ? answerOption : nil, choose: switchTalking)
    } else if mode == .build, let listening, let memory = content.fromMemory {
      ArrangeWordsView(
        exercise: listening.building(memory), context: context, part: part,
        cantListen: $cantListen
      )
      .lessonAnswerOption(part == .screen ? answerOption : nil, choose: switchTalking)
    } else {
      switch part {
      case .screen: screen
      case .turn: turn
      }
    }
  }

  @ViewBuilder
  private var screen: some View {
    ClosingColumn(spacing: 12) {
      if content.fromMemory != nil {
        LineFromMemory(
          content: content, words: listening?.sentenceWordOptions.map(\.word) ?? [],
          isCovered: context.result == nil && !context.isHelped, sound: sound,
          canShow: !isRecording && !context.isLocked && recordInBar?.isChecking != true,
          isRecording: isRecording, result: context.result, show: context.showLine)
      } else {
        targetText
      }
      if mode == .speak, !context.isLocked {
        RecordCue(
          recorder: recordInBar?.recorder, isChecking: recordInBar?.isChecking == true,
          prompt: recordInBar?.line == .noSpeech ? nil : RecordCue.sayIt)
      }
    }
    .lessonAnswerOption(answerOption, choose: switchTalking)
  }

  private var isRecording: Bool { recordInBar?.isRecording == true }

  private var sound: URL? {
    step.lineAudio(spokenMode: mode, isShown: context.result != nil || context.isHelped)
  }

  private var targetText: some View {
    VStack(alignment: .leading, spacing: 4) {
      AccessibilityStack(spacing: 8) {
        MarkedLine(text: content.targetText, result: context.result)
          .typeStyle(.spokenSentence)
          .accessibilityAddTraits(.isHeader)
        LessonInlineAudio(url: sound)
          .disabled(isRecording)
      }
      if let romanization = content.romanization {
        Text(romanization).foregroundStyle(.mutedForeground)
      }
      if let translation = content.translation {
        Text(translation).foregroundStyle(.mutedForeground)
      }
    }
  }

  private func switchTalking() {
    context.select(nil)
    cantTalk = mode == .speak
  }

  @ViewBuilder
  private var turn: some View {
    switch mode {
    case .speak:
      if let input = recording.input {
        input(
          SpokenAnswerContext(
            lessonId: context.lessonId, stepId: step.id, content: content,
            isLocked: context.isLocked,
            waitForRun: waitForRun,
            studySessionId: studySessionId,
            openedRunId: openedRunId,
            usedHelp: content.fromMemory.map { _ in context.isHelped },
            onGraded: context.resolveSpoken, mistake: mistake,
            onPracticeGraded: onPracticeGraded,
            onCheckingChanged: onCheckingChanged))
      }
    case .typed:
      LessonAnswerField(
        label: Text(verbatim: LessonRichText.spoken(content.prompt)),
        text: context.answer?.text ?? "", isLocked: true, isFocused: $isFocused, check: nil
      ) { _ in }
    case .cantAnswer:
      // Only where nothing leaves this screen out, such as the mistakes notebook.
      if recording.input == nil {
        Text("This device can’t record your voice.", tableName: "Player")
          .foregroundStyle(.mutedForeground)
      }
    case .listen, .build:
      EmptyView()
    }
  }

  private var answerOption: LessonAnswerOption.Kind? {
    guard recording.input != nil, mode != .typed, recordInBar?.isChecking != true,
      !context.comesBack
    else {
      return nil
    }
    return mode == .speak
      ? .stopTalking(
        listenInstead: content.fromMemory == nil && listening?.promptAudio != nil && !cantListen)
      : .talk
  }
}

/// The line, with the words that came out as others marked on a miss.
private struct MarkedLine: View {
  let text: String
  let result: LessonStepResult?

  var body: some View {
    let line = text.keepingWordsWhole

    if let result, result.checked, !result.isCorrect, !result.isDisputed,
      let parts = result.heard?.markedLine(text)
    {
      AnswerDiffText(
        text: VerdictDiff.text(
          zip(parts, line.split(whereSeparator: \.isWhitespace).flatMap { [$0, " "] }).map {
            VerdictDiff.Part(kind: $0.kind, text: String($1))
          })
      )
      .accessibilityLabel(Text(verbatim: text))
    } else {
      Text(line)
        .accessibilityLabel(Text(verbatim: text))
    }
  }
}

/// A line the learner already met, asked for by its meaning, with a bar over each of its words.
/// Shown, it takes the bars' place, under what they said when that was another right way to say it.
private struct LineFromMemory: View {
  @ScaledMetric private var barHeight: CGFloat = 24
  @ScaledMetric private var barStep: CGFloat = 16

  let content: SpokenAnswerContent
  let words: [String]
  let isCovered: Bool
  let sound: URL?
  let canShow: Bool
  let isRecording: Bool
  let result: LessonStepResult?
  let show: @MainActor () -> Void

  /// What they said, right in words of their own.
  private var saidInstead: SpokenHeard? {
    guard let result, result.isCorrect, let heard = result.heard, !heard.saysTheLine else {
      return nil
    }
    return heard
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      LessonQuestionText(text: content.translation ?? content.prompt)

      if let saidInstead {
        HeardTranscript(
          heard: saidInstead, needsSound: content.romanization != nil,
          transcript: result?.answerText)
      }

      if isCovered {
        FlowLayout(spacing: 6) {
          ForEach(Array(words.enumerated()), id: \.offset) { _, word in
            RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
              .fill(.muted)
              .frame(width: width(of: word), height: barHeight)
              .frame(minHeight: 44)
              .accessibilityHidden(true)
          }
          Button(action: show) {
            Image(systemName: ActionIcon.reveal.rawValue)
              .frame(width: 44, height: 44)
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
          // Shown, the line plays, so it can't be while the microphone is on.
          .disabled(!canShow)
          .accessibilityLabel(
            Text(
              "Show the sentence", tableName: "Player",
              comment:
                "Accessibility label of the button beside a sentence the learner has to say from memory. It shows the hidden sentence."
            ))
        }
      } else {
        VStack(alignment: .leading, spacing: 4) {
          AccessibilityStack(spacing: 8) {
            if saidInstead == nil {
              MarkedLine(text: content.targetText, result: result).typeStyle(.lessonText)
            } else {
              FeedbackLine.alsoCorrect(content.targetText.keepingWordsWhole).typeStyle(.lessonText)
            }
            LessonInlineAudio(url: sound)
              .disabled(isRecording)
          }
          if let romanization = content.romanization {
            Text(romanization).typeStyle(.body).foregroundStyle(.mutedForeground)
          }
        }
        .frame(minHeight: 44)
      }
    }
  }

  /// Wide enough to tell a short word from a long one, never which word it is.
  private func width(of word: String) -> CGFloat {
    barStep * CGFloat(min(max((word.count + 2) / 3, 1), 4) + 1)
  }
}

/// A leading column whose views that draw nothing take no room and no spacing, as main's
/// `empty:hidden` does.
struct ClosingColumn: Layout {
  let spacing: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let sizes = subviews.map {
      $0.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil))
    }
    let shown = sizes.filter { $0.height > 0 }

    return CGSize(
      width: proposal.width ?? shown.map(\.width).max() ?? 0,
      height: shown.map(\.height).reduce(0, +) + spacing * CGFloat(max(shown.count - 1, 0)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    var y = bounds.minY

    for subview in subviews {
      let size = subview.sizeThatFits(ProposedViewSize(width: bounds.width, height: nil))
      subview.place(
        at: CGPoint(x: bounds.minX, y: y),
        proposal: ProposedViewSize(width: bounds.width, height: size.height))

      if size.height > 0 {
        y += size.height + spacing
      }
    }
  }
}

struct SummaryStepView: View {
  let content: SummaryContent

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Summary", tableName: "Player")
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)
      Text(
        "\(content.ideas.count) ideas to take from this lesson", tableName: "Player",
        comment: "Under a lesson summary's title: how many ideas it lists"
      )
      .typeStyle(.reading)
      .foregroundStyle(.mutedForeground)
    }

    LessonSummaryIdeas(ideas: content.ideas.map(\.text))
  }
}

struct StepMedia: View {
  let step: LessonStep
  let visual: LessonVisual?
  var asks = false
  var hero = false
  var opens = false

  var body: some View {
    LessonPictureView(
      image: step.image, alt: step.picture?.alt, isPending: step.imagePending, asks: asks,
      hero: hero, opens: opens)

    if let visual {
      LessonVisualView(visual: visual, isQuestion: asks)
    }
  }
}
