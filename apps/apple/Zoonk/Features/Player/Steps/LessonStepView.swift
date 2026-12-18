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
}

enum LessonStepPart {
  case screen
  case turn
}

struct LessonStepView: View {
  @Environment(\.activityRenderers) private var activityRenderers
  @Environment(AppliedFigures.self) private var appliedFigures: AppliedFigures?

  let step: LessonStep
  let state: LessonPlayerState
  let store: LessonPlayerStore
  let part: LessonStepPart

  var body: some View {
    content
      .environment(store.work(for: step.id, round: state.rounds[step.id] ?? 0))
      .environment(
        \.highlightsLessonTerms, step.isExplaining && store.lesson?.targetLanguage == nil
      )
      .environment(\.isLanguageLesson, store.lesson?.targetLanguage != nil)

    // A buddy drawing applied to an acting screen sits under it; the screen keeps its grading.
    if part == .screen, step.kind != .explanation,
      let applied = appliedFigures?.figure(for: step.id, read: store.forms?.readApplied ?? [])
    {
      ExploredActivityView(explore: applied.explore)
        .environment(store.work(for: "\(step.id)#\(applied.changeId)", round: 0))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Drawing", tableName: "Tutor"))
    }
  }

  @ViewBuilder
  private var content: some View {
    switch step.content {
    case .hook(let content):
      HookStepView(
        step: step, content: content, context: context, part: part,
        openingMap: store.lesson?.openingMap)
    case .explanation(let content):
      ExplanationStepView(
        step: step, content: content, part: part, forms: store.forms,
        work: { store.work(for: "\(step.id)#\($0.rawValue)", round: 0) })
    case .workedExample(let content):
      WorkedExampleStepView(
        step: step, content: content, shown: state.revealed[step.id] ?? 1, part: part)
    case .challenge(let content):
      ChallengeStepView(
        step: step, content: content, state: state, select: store.select, team: store.challengeTeam,
        part: part)
    case .check, .typedAnswer, .spokenAnswer, .activity, .language:
      LessonQuestionStepView(
        step: step, context: context, part: part,
        cantTalk: Binding(get: { store.cantTalkToday }, set: { store.cantTalkToday = $0 }),
        cantListen: Binding(get: { store.cantListenToday }, set: { store.cantListenToday = $0 }),
        waitForRun: { await store.ensureRunForAnswer() },
        studySessionId: { store.studySessionId })
    case .simulation(let content):
      SimulationStepView(step: step, content: content, state: state, store: store, part: part)
    case .summary(let content):
      if part == .screen { SummaryStepView(content: content) }
    case .unsupported:
      if part == .screen { UnsupportedStepMessage() }
    }
  }

  private var context: LessonStepContext {
    LessonStepContext(
      lessonId: state.lessonId,
      answer: state.answers[step.id],
      result: state.results[step.id] ?? (step.id == state.currentStep?.id ? state.missedTry : nil),
      isLocked: state.phase != .playing,
      opensKeyboard: state.notice == nil,
      waitsForPicture: step.isRequiredPictureDrawing(openedAt: store.openedAt),
      lastMoveId: state.lastMoveId(step),
      moveOn: { store.continueLesson() },
      select: { store.select($0) },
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
  var mistake: SpokenMistakeTarget? = nil
  var onPracticeGraded: (@MainActor (Components.Schemas.MistakePracticeFeedback) -> Void)? = nil
  var onCheckingChanged: (@MainActor (Bool) -> Void)? = nil

  var body: some View {
    switch step.content {
    case .check(let content):
      CheckStepView(step: step, content: content, context: context, part: part)
    case .typedAnswer(let content):
      TypedAnswerStepView(content: content, context: context, part: part)
    case .spokenAnswer(let content, let listening):
      SpokenAnswerStepView(
        step: step, content: content, listening: listening, context: context,
        cantTalk: $cantTalk, cantListen: $cantListen,
        waitForRun: waitForRun, studySessionId: studySessionId, part: part, mistake: mistake,
        onPracticeGraded: onPracticeGraded, onCheckingChanged: onCheckingChanged)
    case .activity(let content):
      ActivityStepView(step: step, content: content, context: context, part: part)
    case .language(let exercise, let hints):
      LanguageStepView(
        exercise: exercise, wordHints: hints, context: context, part: part,
        cantListen: $cantListen)
    default: EmptyView()
    }
  }
}

extension LessonOption {
  /// The mark on the option a way back's learner picked last time, so they can try another.
  static func lastMove(_ id: String, context: LessonStepContext) -> String? {
    guard id == context.lastMoveId else { return nil }

    return String(
      localized: "Last time", table: "Player",
      comment:
        "Small mark on one option when the lesson brings the learner back to a decision they already made: the option they picked that time, so they can try another."
    )
  }
}

struct LessonStepContext {
  let lessonId: String
  let answer: LessonAnswer?
  let result: LessonStepResult?
  let isLocked: Bool
  /// A written answer's field takes focus as its screen opens, unless a notice shows over the
  /// screen: the rising keyboard would scroll it away before the learner reads it.
  var opensKeyboard = true
  /// Picks wait while the numbered picture the question is about is still being drawn, as on main.
  let waitsForPicture: Bool
  /// On a way back, the option the learner picked last time at the decision it reopens.
  var lastMoveId: String? = nil
  /// Moves on without an answer, as a rule's "Not now" does.
  var moveOn: (@MainActor () -> Void)? = nil
  let select: @MainActor (LessonAnswer?) -> Void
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
  /// A map that comes while the scene is read shows from the next visit, so the scene doesn't move.
  @State private var showsOpeningMap: Bool

  init(
    step: LessonStep, content: HookContent, context: LessonStepContext, part: LessonStepPart,
    openingMap: LessonSummary?
  ) {
    self.step = step
    self.content = content
    self.context = context
    self.part = part
    self.openingMap = openingMap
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
      // A situation's decision is never scored either, but it's no guess: its instruction leads.
      if content.situation == nil {
        Chip(
          Text(
            "Just a guess, it doesn’t count", tableName: "Player",
            comment:
              "Chip above the lesson's guess, which the learner answers after the opening scene and the first explanation. Guesses are never scored."
          ),
          systemImage: "dice")
      }
      StepMedia(step: step, visual: content.visual, asks: true, opens: true)
      if let situation = content.context {
        LessonContextText(situation)
      }
      LessonQuestionText(text: question)
    } else {
      if !isPaneSplit {
        StepMedia(step: step, visual: nil, hero: true)
      }

      LessonTextBlocks(content.text ?? "")
        .typeStyle(.lessonText)

      if !isPaneSplit, let visual = content.visual {
        LessonVisualView(visual: visual)
      }

      if showsOpeningMap, let openingMap {
        LessonOpeningMap(summary: openingMap)
      }
    }
  }

  @ViewBuilder
  private var turn: some View {
    if content.asksGuess, let options = content.options {
      let situated = content.situation != nil

      LessonOptionList(
        options: options.map {
          LessonOption(
            id: $0.id, text: $0.text, tag: LessonOption.lastMove($0.id, context: context),
            isCorrect: $0.isCorrect)
        },
        selectedId: context.answer.flatMap { if case .hookGuess(let id) = $0 { id } else { nil } },
        isChecked: context.result?.checked == true && !situated,
        pickedCorrect: context.result?.isCorrect,
        isLocked: context.isLocked || context.waitsForPicture
          || (situated && context.result != nil),
        isGuess: true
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
  @Environment(AppliedFigures.self) private var appliedFigures: AppliedFigures?

  let step: LessonStep
  let content: ExplanationContent
  let part: LessonStepPart
  /// The lesson's forms, for a learner with a goal.
  var forms: LessonForms?
  /// Each form keeps what the learner moved on it, so a flip back finds it as they left it.
  var work: (LessonForm) -> ActivityWork = { _ in ActivityWork() }

  private var applied: AppliedFigure? {
    appliedFigures?.figure(for: step.id, read: forms?.readApplied ?? [])
  }

  private var showsOriginal: Bool {
    forms?.showsOriginal(step.id, applied: applied) ?? (applied == nil)
  }

  private var showsPicture: Bool { forms?.hidesPicture(step.id) != true }

  /// A labeled diagram's key means nothing without the picture it labels.
  private var isExploredPictureLost: Bool {
    content.explore?.template == "labeledDiagram" && step.image == nil && !step.imagePending
  }

  var body: some View {
    switch part {
    case .screen:
      if !isPaneSplit, showsOriginal, showsPicture {
        StepMedia(step: step, visual: nil, hero: true)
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

      if !isPaneSplit, showsOriginal, let visual = content.visual {
        LessonVisualView(visual: visual)
      }
    case .turn:
      if let forms {
        LessonFormFlips(stepId: step.id, forms: forms, applied: applied)
      }

      if showsOriginal {
        if isPaneSplit {
          StepMedia(step: step, visual: content.visual, hero: true, showsPicture: showsPicture)
        }

        if let explore = content.explore, !isExploredPictureLost {
          ExploredActivityView(explore: explore)
        }
      } else if let shown = shownForm {
        LessonFormDrawing(content: shown)
          .environment(work(shown.form))
          .id(shown.form)
      }

      if forms?.unavailable.contains(step.id) == true {
        Text("This view is unavailable.", tableName: "Player")
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .frame(maxWidth: .infinity)
          .onAppear {
            announcePolitely(String(localized: "This view is unavailable.", table: "Player"))
          }
      }

      if let line = forms?.worldLine(step.id) {
        LessonWorldLine(text: line)
      }
    }
  }

  private var shownForm: LessonFormContent? {
    guard let forms else {
      return applied.map { .drawing(form: $0.form, explore: $0.explore) }
    }

    return forms.shown(step.id, applied: applied)?.content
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
  @Environment(\.passageBeside) private var passageBeside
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

      if !passageBeside { LessonQuestionText(text: content.question) }
    case .turn:
      if passageBeside { LessonQuestionText(text: content.question) }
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
  let content: TypedAnswerContent
  let context: LessonStepContext
  @Environment(\.passageBeside) private var passageBeside
  let part: LessonStepPart
  @FocusState private var isFocused: Bool

  var body: some View {
    switch part {
    case .screen:
      if let context = content.context {
        LessonContextText(context)
      }

      if content.isOwnWords {
        Chip(
          Text(
            "In your own words", tableName: "Player"),
          systemImage: "pencil.line")
      }

      if !passageBeside { LessonQuestionText(text: content.question) }

      if let visual = content.visual {
        LessonVisualView(visual: visual, isQuestion: true)
      }
    case .turn:
      if passageBeside { LessonQuestionText(text: content.question) }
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
  @Environment(\.isLanguageLesson) private var isLanguageLesson
  @Environment(\.horizontalSizeClass) private var sizeClass

  private static let answerLimit = 1000
  private var textStyle: TypeStyle { sizeClass == .regular ? .wideAnswer : .reading }

  private var prompt: Text {
    isNumber
      ? Text("Your answer", tableName: "Player")
      : Text("Write your answer", tableName: "Player")
  }

  var body: some View {
    field
      // The learner's keyboard may speak another language, whose corrections rewrite right words,
      // and SwiftUI can't pick the keyboard's language.
      .autocorrectionDisabled(isLanguageLesson)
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
        text: answer, limit: Self.answerLimit, prompt: prompt, label: label ?? prompt,
        onSubmit: submit
      )
      .lineLimit(4...8)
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
  let part: LessonStepPart
  var mistake: SpokenMistakeTarget? = nil
  var onPracticeGraded: (@MainActor (Components.Schemas.MistakePracticeFeedback) -> Void)? = nil
  var onCheckingChanged: (@MainActor (Bool) -> Void)? = nil

  private var mode: SpokenAnswerMode {
    step.spokenAnswerMode(
      canSpeak: recording.input != nil, cantTalk: cantTalk, cantListen: cantListen,
      answer: context.answer, heard: context.result?.heard) ?? .cantAnswer
  }

  var body: some View {
    if mode == .listen, let listening {
      ArrangeWordsView(
        exercise: listening, context: context, part: part, cantListen: $cantListen)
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
      VStack(alignment: .leading, spacing: 4) {
        Text(content.targetText)
          .typeStyle(.spokenSentence)
          .accessibilityAddTraits(.isHeader)
        if let romanization = content.romanization {
          Text(romanization).foregroundStyle(.mutedForeground)
        }
        if let translation = content.translation {
          Text(translation).foregroundStyle(.mutedForeground)
        }
      }
      if mode == .speak, !context.isLocked {
        RecordCue(recorder: recordInBar?.recorder, isChecking: recordInBar?.isChecking == true)
      }
      modeSwitch
    }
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
    case .listen:
      EmptyView()
    }
  }

  /// An answer started one way doesn't carry over.
  @ViewBuilder
  private var modeSwitch: some View {
    if recording.input != nil, mode != .typed {
      Button {
        context.select(nil)
        cantTalk = mode == .speak
      } label: {
        if mode == .speak {
          Label {
            Text(
              "I can’t talk now", tableName: "Player"
            )
          } icon: {
            Image(systemName: "mic.slash")
          }
        } else {
          Label {
            Text(
              "I can talk now", tableName: "Player")
          } icon: {
            Image(systemName: "mic")
          }
        }
      }
      .buttonStyle(.outline)
      .controlSize(.large)
      .modifier(LessonWayOut(isLocked: context.isLocked))
      // Main's label says where it leads when the screen has a listening version.
      .accessibilityHint(
        mode == .speak && listening?.promptAudio != nil && !cantListen
          ? Text(
            LocalizedStringResource(
              "listenInstead", defaultValue: "Listen", table: "Player"))
          : Text(verbatim: ""))
    }
  }
}

/// Keep the prompt still when the check hides the switches. Large text needs that space for
/// the learner's answer and verdict.
struct LessonWayOut: ViewModifier {
  @Environment(\.stacksContent) private var isStacked
  let isLocked: Bool

  func body(content: Content) -> some View {
    if !isLocked || !isStacked {
      ButtonRow { content }
        .disabled(isLocked)
        .opacity(isLocked ? 0 : 1)
        .accessibilityHidden(isLocked)
    }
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
  var showsPicture = true

  var body: some View {
    if showsPicture {
      LessonPictureView(
        image: step.image, alt: step.picture?.alt, isPending: step.imagePending, asks: asks,
        hero: hero, opens: opens)
    }

    if let visual {
      LessonVisualView(visual: visual, isQuestion: asks)
    }
  }
}
