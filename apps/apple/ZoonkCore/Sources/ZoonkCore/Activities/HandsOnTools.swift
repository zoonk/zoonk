import Foundation

/// Mirrors main's `hands-on-tools`: the tools a lesson outside languages practices with. Nothing a
/// learner tries on one counts against them: a try that doesn't work stays on the tool, says what to
/// change and is never sent.
extension ActivityStepContent {
  private static let handsOnTools: Set<String> = [
    "chartReader", "codeRunner", "codeTracer", "findError", "formulaModel", "keyboardFretboard",
    "mapExplorer", "matchPairs", "notationPlayer", "patternTester", "processOrder", "rhythmTapper",
    "shortWriting", "sketch", "speak", "sqlPlayground", "timeline",
  ]

  /// Each does something by itself: a program runs, a tune plays.
  private static let shownFirst: Set<String> = ["codeRunner", "notationPlayer", "rhythmTapper"]

  private var fields: JSONValue? { payload["fields"] }

  private func text(_ key: String) -> String? {
    if case .string(let text)? = fields?[key] { text } else { nil }
  }

  public var isHandsOn: Bool { practice != nil && Self.handsOnTools.contains(template) }

  /// Whether the learner first watches or hears the tool do something (a program run, a chord
  /// sound). With nothing to show, a screen before the work would only say the same thing twice.
  public var isShownFirst: Bool {
    guard isHandsOn else { return practice != nil }

    switch template {
    case "chartReader":
      if case .array(let spans)? = fields?["spans"] { return spans.count > 1 }
      return false
    case "keyboardFretboard":
      if case .bool(true)? = fields?["byEar"] { return false }
      return fields?["start"].map { $0 != .null } ?? false
    default:
      return Self.shownFirst.contains(template)
    }
  }

  /// Whether touching one thing on the screen is the whole answer, so nothing waits for a Check.
  public var answersOnTouch: Bool {
    guard isHandsOn else { return false }
    if case .choice = check { return true }
    if template == "findError" { return true }
    return template == "mapExplorer" && fields?["target"]?["count"] == .number(1)
  }

  /// A tool with a question about it asks only that: its own instruction would be a second one.
  public var askedQuestion: String? {
    guard isHandsOn else { return nil }

    return switch check {
    case .choice(let question, _, _, _), .numeric(let question, _, _, _, _, _, _): question
    case .interaction, .explore: nil
    }
  }

  /// What the learner has to know to do the work, over the line that asks for it.
  public var problem: String? {
    switch template {
    case "findError": text("problem")
    case "patternTester": text("task")
    case "shortWriting", "speak": text("situation")
    default: isShownFirst ? nil : practice?.bridge.text
    }
  }

  /// Why the option they tried isn't it, or the next thing to look at.
  public func missLine(_ answer: ActivityAnswer?) -> String? {
    if case .choice(_, let options, _, _) = check,
      let tried = options.first(where: { $0.id == answer?.optionId })
    {
      return tried.reason
    }
    return practice?.hints.last?.text
  }
}

extension LessonStep {
  /// The tool this screen is worked with, nil on any other.
  public var handsOn: ActivityStepContent? {
    if case .activity(let content) = content, content.isHandsOn { content } else { nil }
  }
}
