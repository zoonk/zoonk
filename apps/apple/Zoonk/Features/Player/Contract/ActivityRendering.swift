import SwiftUI

/// The answer lives in the player's state, never in the canvas: the canvas shows `answer` and
/// reports changes with `setAnswer`.
struct ActivityCanvasContext {
  let template: String
  let payload: JSONValue
  /// Nil while exploring.
  let check: ActivityCheck?
  let phase: ActivityPhase
  let answer: ActivityAnswer?
  let setAnswer: @MainActor (ActivityAnswer?) -> Void
  /// Sets a finished answer and checks it once, for a canvas whose last move ends it (a match
  /// board's last pair), so there's no Check to press.
  let complete: @MainActor (ActivityAnswer) -> Void
  var data: ActivityData? = nil
  var baseMap: ActivityBaseMap?
  /// A numeric check's answer as the verdict writes it.
  var roundedAnswer: ActivityRoundedAnswer? = nil
  var codeLanguage: CodeLanguageDescriptor? = nil

  func fields<Fields: Decodable>(as type: Fields.Type = Fields.self) throws -> Fields {
    try (payload["fields"] ?? .null).decode(as: type)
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
  let work: ActivityWork?
}

enum CanvasQuestion {
  case filling, editing, filled, ready
}

/// A renderer draws the canvas only; the player owns the prompt, the check and the feedback. An
/// `interaction` check's answer is the canvas's end state: the canvas calls `setAnswer` with it (nil
/// while it isn't an answer yet).
struct ActivityRenderer: Sendable {
  let question: @MainActor @Sendable (ActivityStepContent, ActivityWork) -> CanvasQuestion
  let template: String
  /// Mirrors main's `badge`: none for most templates.
  let badge: ActivityBadge.Rule?
  /// Mirrors main's `checkFirst`.
  let showsCheckFirst: @Sendable (ActivityStepContent) -> Bool
  /// Mirrors main's `answersOnCanvas`: the canvas takes the numeric answer itself, so the step asks
  /// no second question with a field of its own.
  let answersOnCanvas: Bool
  /// Computed like core's `checkActivityAnswer`, for instant feedback. Without it, the player waits
  /// for the server's verdict.
  let grade: (@Sendable (ActivityStepContent, ActivityAnswer) -> Bool)?
  let canAnswer: @Sendable (ActivityStepContent) -> Bool
  let canvas: @MainActor @Sendable (ActivityCanvasContext) -> AnyView
  /// Main's `explain`: what a check has to say in words, which the board doesn't add under itself
  /// so nothing on the screen moves. Nil when this check has nothing to say, so the bar offers no
  /// Explain for it.
  let explain: @MainActor @Sendable (ActivityChecked) -> AnyView?

  /// `drawsPanel`: the canvas puts its board in an `ActivityCanvasPanel` itself, so it can set
  /// something under the panel, such as main's way out of a question asked by ear.
  init<Fields: Decodable & Sendable, Canvas: View>(
    template: String,
    badge: ActivityBadge.Rule? = nil,
    showsCheckFirst: @escaping @Sendable (ActivityStepContent) -> Bool = { _ in false },
    answersOnCanvas: Bool = false,
    grade: (@Sendable (ActivityStepContent, ActivityAnswer) -> Bool)? = nil,
    canAnswer: @escaping @Sendable (Fields) -> Bool = { _ in true },
    explain: (@MainActor @Sendable (ActivityChecked, Fields) -> AnyView?)? = nil,
    drawsPanel: Bool = false,
    question: (@MainActor @Sendable (Fields, ActivityWork) -> CanvasQuestion)? = nil,
    @ViewBuilder canvas: @escaping @MainActor @Sendable (ActivityCanvasContext, Fields) -> Canvas
  ) {
    self.template = template
    self.question = { content, work in
      guard let question, let fields = try? content.fields(as: Fields.self) else { return .ready }
      return question(fields, work)
    }
    self.badge = badge
    self.showsCheckFirst = showsCheckFirst
    self.answersOnCanvas = answersOnCanvas
    self.grade = grade
    self.canAnswer = { content in
      (try? content.fields(as: Fields.self)).map(canAnswer) ?? false
    }
    self.explain = { checked in
      guard let explain, let fields = try? checked.content.fields(as: Fields.self) else {
        return nil
      }

      return explain(checked, fields)
    }
    self.canvas = { context in
      guard let fields = try? context.fields(as: Fields.self) else { return AnyView(EmptyView()) }
      guard !drawsPanel else { return AnyView(canvas(context, fields)) }
      return AnyView(ActivityCanvasPanel(data: context.data) { canvas(context, fields) })
    }
  }
}

struct ActivityCanvasPanel<Content: View>: View {
  let data: ActivityData?
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      content
      ActivityDataNote(data: data)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .activityPanel()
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
  /// `unsupported`, and an activity it can't answer becomes one here.
  func playable(_ step: LessonStep) -> LessonStep {
    isUnplayable(step) ? step.unsupported : step
  }

  func isUnplayable(_ step: LessonStep) -> Bool {
    if step.kind == .unsupported { return true }
    guard case .activity(let content) = step.content else { return false }
    let renderer = renderer(for: content.template)
    switch content.check {
    case .interaction:
      return renderer?.canAnswer(content) != true
    case .numeric where renderer?.answersOnCanvas == true:
      return renderer?.canAnswer(content) != true
    default:
      return false
    }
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
