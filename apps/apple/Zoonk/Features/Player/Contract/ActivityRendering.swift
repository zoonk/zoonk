import SwiftUI

/// The answer lives in the player's state, never in the canvas: the canvas shows `answer` and
/// reports changes with `setAnswer`.
/// What a lesson says once a tool has done its thing by itself, in place of the tool's own words.
struct ShownWords {
  let word: String
  let line: String
  /// The learner already watched it, so it opens as it ended.
  let isDone: Bool
  let onDone: @MainActor () -> Void
}

struct ActivityCanvasContext {
  var optionPictures: [String: LessonStepImage] = [:]
  var imagePending = false
  /// The tool shows what it does before it's the learner's turn.
  var preview = false
  /// Set only with `preview`, on a screen of the lesson's own.
  var shown: ShownWords?
  /// Their last try isn't it: what they did stays on the canvas, marked, for them to go on from.
  var missed = false
  var showsDebrief = false
  var result: LessonStepResult?
  var isPractice: Bool { payload["practice"] != nil }
  let template: String
  let payload: JSONValue
  /// Nil while exploring.
  let check: ActivityCheck?
  let phase: ActivityPhase
  var answer: ActivityAnswer?
  let setAnswer: @MainActor (ActivityAnswer?) -> Void
  /// Sets a finished answer and checks it once, for a canvas whose last move ends it (a match
  /// board's last pair), so there's no Check to press.
  let complete: @MainActor (ActivityAnswer) -> Void
  var data: ActivityData? = nil
  var baseMap: ActivityBaseMap?
  /// A numeric check's answer as the verdict writes it.
  var roundedAnswer: ActivityRoundedAnswer? = nil
  var codeLanguage: CodeLanguageDescriptor? = nil
  /// Set only for `play`.
  var score: PlayScore? = nil

  /// What a try that didn't work can look at next, nil outside a practice.
  var lastHint: String?
  /// Whether touching one thing is the whole answer, so nothing waits for a Check.
  var answersOnTouch = false

  func fields<Fields: Decodable>(as type: Fields.Type = Fields.self) throws -> Fields {
    try payload.activityFields(as: type)
  }
}

extension ActivityCheck {
  /// A numeric check's answer.
  var numericAnswer: Double? {
    if case .numeric(_, let answer, _, _, _, _, _) = self { answer } else { nil }
  }
}

/// A checked answer, for what its board has to say in Explain.
struct ActivityChecked {
  let content: ActivityStepContent
  let answer: ActivityAnswer?
  let isCorrect: Bool
  /// The learner's work on the canvas (code run, pieces placed), when Explain needs it.
  var result: LessonStepResult? = nil
  let work: ActivityWork?
}

enum CanvasQuestion {
  case filling, editing, filled, ready
}

struct ActivityRenderer: Sendable {
  let question: @MainActor @Sendable (ActivityStepContent, ActivityWork) -> CanvasQuestion
  let template: String
  let personalHints: Bool
  let continuesAfterCheck: Bool
  let checksEachPair: Bool
  /// Whether the canvas says itself what a try that didn't work came to.
  let saysMiss: Bool
  /// Whether what came out of a try is at the canvas's foot, so it's brought up over the verdict.
  let endsWithResult: Bool
  let showsSortedBoard: Bool
  let firstTryCount: (@Sendable (ActivityStepContent, ActivityAnswer) -> VerdictCount?)?
  let mistakeReason: (@Sendable (ActivityStepContent, ActivityAnswer, LessonStepResult) -> String?)?
  let misses: (@MainActor @Sendable (ActivityStepContent, LessonAnswer?) -> MatchMisses?)?
  let numeric: @MainActor @Sendable (Double, ActivityWork) -> ActivityAnswer
  let reading: (@Sendable (ActivityStepContent, ActivityAnswer?) -> Double?)?
  let numericQuestionAsTitle: @Sendable (ActivityStepContent) -> Bool
  let readingText: ReadingText?
  typealias ReadingText =
    @Sendable (ActivityStepContent, ActivityAnswer, Double) -> (answer: String?, correct: String?)?
  let resultTitle: @MainActor @Sendable (ActivityStepContent, LessonStepResult) -> String?
  /// Mirrors main's `answersOnCanvas`: the canvas takes the numeric answer itself, so the step asks
  /// no second question with a field of its own.
  let answersOnCanvas: Bool
  /// Computed like core's `checkActivityAnswer`, for instant feedback. Without it, the player waits
  /// for the server's verdict.
  let grade: (@Sendable (ActivityStepContent, ActivityAnswer) -> Bool)?
  /// What the canvas draws from, nil when it needs something this version doesn't know.
  let drawing: @Sendable (JSONValue) -> (any Sendable)?
  let canvas: @MainActor @Sendable (ActivityCanvasContext) -> AnyView
  /// Main's `explain`: what a check has to say in words, which the board doesn't add under itself
  /// so nothing on the screen moves. Nil when this check has nothing to say, so the bar offers no
  /// Explain for it.
  let explain: @MainActor @Sendable (ActivityChecked) -> AnyView?

  init<Fields: Decodable & Sendable, Canvas: View>(
    template: String,
    answersOnCanvas: Bool = false,
    panel: Bool = true,
    personalHints: Bool = false,
    continuesAfterCheck: Bool = false,
    checksEachPair: Bool = false,
    saysMiss: Bool = false,
    endsWithResult: Bool = false,
    showsSortedBoard: Bool = false,
    firstTryCount: (@Sendable (ActivityStepContent, ActivityAnswer) -> VerdictCount?)? = nil,
    mistakeReason: (@Sendable (ActivityStepContent, ActivityAnswer, LessonStepResult) -> String?)? =
      nil,
    misses: (@MainActor @Sendable (ActivityStepContent, LessonAnswer?) -> MatchMisses?)? = nil,
    numeric: @escaping @MainActor @Sendable (Double, ActivityWork) -> ActivityAnswer = { value, _ in
      .numeric(value)
    },
    reading: (@Sendable (ActivityStepContent, ActivityAnswer?) -> Double?)? = nil,
    numericQuestionAsTitle: (@Sendable (Fields) -> Bool)? = nil,
    readingText: ReadingText? = nil,
    resultTitle: (@MainActor @Sendable (Fields, LessonStepResult) -> String?)? = nil,
    expected: (@Sendable (Fields) -> ActivityExpectedAnswer?)? = nil,
    grade: (@Sendable (ActivityStepContent, ActivityAnswer) -> Bool)? = nil,
    canDraw: @escaping @Sendable (Fields) -> Bool = { _ in true },
    explain: (@MainActor @Sendable (ActivityChecked, Fields) -> AnyView?)? = nil,
    question: (@MainActor @Sendable (Fields, ActivityCheck, ActivityWork) -> CanvasQuestion)? =
      nil,
    @ViewBuilder canvas: @escaping @MainActor @Sendable (ActivityCanvasContext, Fields) -> Canvas
  ) {
    self.template = template
    self.question = { content, work in
      guard let question, let fields = try? content.fields(as: Fields.self) else { return .ready }
      return question(fields, content.check, work)
    }
    self.personalHints = personalHints
    self.continuesAfterCheck = continuesAfterCheck
    self.checksEachPair = checksEachPair
    self.saysMiss = saysMiss
    self.endsWithResult = endsWithResult
    self.showsSortedBoard = showsSortedBoard
    self.firstTryCount = firstTryCount
    self.mistakeReason = mistakeReason
    self.misses = misses
    self.numeric = numeric
    self.reading = reading
    self.numericQuestionAsTitle = { content in
      guard let numericQuestionAsTitle, let fields = try? content.fields(as: Fields.self) else {
        return false
      }
      return numericQuestionAsTitle(fields)
    }
    self.readingText = readingText
    self.resultTitle = { content, result in
      guard let resultTitle, let fields = try? content.fields(as: Fields.self) else { return nil }
      return resultTitle(fields, result)
    }
    self.answersOnCanvas = answersOnCanvas
    self.grade = grade ?? expected.map { ActivityExpectedAnswer.grader(Fields.self, expected: $0) }
    self.drawing = { payload in
      guard let fields = try? payload.activityFields(as: Fields.self), canDraw(fields) else {
        return nil
      }
      return fields
    }
    self.explain = { checked in
      guard let explain, let fields = try? checked.content.fields(as: Fields.self) else {
        return nil
      }

      return explain(checked, fields)
    }
    self.canvas = { context in
      guard let fields = try? context.fields(as: Fields.self) else { return AnyView(EmptyView()) }
      var context = context
      if context.isPractice, context.answer?.kind == "revealed", case .interaction = context.check,
        let solution = expected?(fields)
      {
        context.answer = solution.answer
      }
      let body = VStack(alignment: .leading, spacing: 12) {
        canvas(context, fields)
        ActivityDataNote(data: context.data)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      // A tool that's only watched is part of the page: the panel says hands go there.
      if panel, !context.preview { return AnyView(body.activityPanel()) }
      return AnyView(body.groupBoxStyle(PanelGroupBoxStyle(isActivityBox: true)))
    }
  }
}

struct ActivityRendererRegistry: Sendable {
  private let renderers: [String: ActivityRenderer]

  init(_ renderers: [ActivityRenderer]) {
    self.renderers = Dictionary(
      renderers.map { ($0.template, $0) }, uniquingKeysWith: { _, last in last })
  }

  func renderer(for template: String) -> ActivityRenderer? {
    renderers[template]
  }

  /// The one place that decides what this build can play: a kind it doesn't know already decodes as
  /// `unsupported`, and an activity it can't draw becomes one here. An explanation only goes without
  /// a drawing it can't show.
  func playable(_ step: LessonStep) -> LessonStep {
    if isUnplayable(step) { return step.unsupported }
    guard case .explanation(let content) = step.content, let explore = content.explore,
      drawing(explore) == nil
    else { return step }
    return step.withoutExplore
  }

  /// Any question is about what its canvas draws, so without one it can't be answered fairly.
  func isUnplayable(_ step: LessonStep) -> Bool {
    guard case .activity(let content) = step.content else { return step.kind == .unsupported }
    guard renderer(for: content.template)?.drawing(content.payload) != nil,
      hasItsScore(content.template, content.score)
    else { return true }
    return content.check.isExplore && content.tool?.explores != true
  }

  /// What a figure draws from, nil when this version doesn't know its template or a value in it.
  func drawing(_ content: ActivityExploreContent) -> (any Sendable)? {
    switch content.template {
    case "table": LessonFigureView.table(content)
    case "workedSteps": LessonFigureView.workedSteps(content)
    case _ where !hasItsScore(content.template, content.score): nil
    default: renderer(for: content.template)?.drawing(content.payload)
    }
  }

  /// A set is drawn, sounded and judged from its score, which the API sends beside its fields.
  private func hasItsScore(_ template: String, _ score: PlayScore?) -> Bool {
    template != PlayFields.template || score != nil
  }

  /// An activity step's instant grade, so its check doesn't wait for the server.
  func grade(for step: LessonStep) -> ((ActivityStepContent, ActivityAnswer) -> Bool)? {
    guard case .activity(let content) = step.content else {
      return nil
    }

    return renderer(for: content.template)?.grade
  }

  static let empty = ActivityRendererRegistry([])
}

extension EnvironmentValues {
  @Entry var activityRenderers: ActivityRendererRegistry = .empty
}
