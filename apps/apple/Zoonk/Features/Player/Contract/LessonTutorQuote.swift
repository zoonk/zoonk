import Foundation

struct LessonTutorQuote: Hashable, Sendable {
  enum Answer: Hashable, Sendable {
    case checked
    case picked(String)
    case written(String)
  }

  let subject: String
  var answer: Answer?
}

extension LessonPlayerState {
  var tutorQuote: LessonTutorQuote? {
    guard let step = currentStep, let subject = step.tutorSubject else { return nil }

    var quote = LessonTutorQuote(subject: subject)
    if phase == .feedback, step.kind != .hook, let text = currentResult?.answerText, !text.isEmpty {
      switch step.kind {
      case .typedAnswer, .spokenAnswer: quote.answer = .written(text)
      default: quote.answer = .picked(text)
      }
    }
    return quote
  }
}

extension LessonStep {
  fileprivate var tutorSubject: String? {
    let text: String?
    switch content {
    case .check(let check): text = LessonQuestionParts(check.question).question
    case .typedAnswer(let typed): text = LessonQuestionParts(typed.question).question
    case .hook(let hook):
      guard hook.variant == .guess, let question = hook.question else { return nil }
      text = LessonQuestionParts(question).question
    case .activity(let activity): text = activity.prompt
    case .spokenAnswer(let spoken, _): text = spoken.prompt
    case .explanation(let explanation): text = explanation.title
    case .workedExample(let example): text = example.title
    case .simulation(let simulation):
      let situation = simulation.situation
      text =
        switch simulation.screen {
        case .run: situation.beats.first?.prompt
        case .wayBack: situation.wayBack.afterBite
        case .rule: simulation.ruleSlot?.prompt
        case .twist: simulation.twist?.prompt
        }
    case .chapterCase, .summary, .language, .unsupported: return nil
    }

    guard let line = text?.split(whereSeparator: \.isWhitespace).joined(separator: " "),
      !line.isEmpty
    else { return nil }
    let limit = 80
    guard line.count > limit else { return line }
    let cut = line.prefix(limit)
    if let space = cut.lastIndex(of: " "), cut[..<space].count > limit / 2 {
      return cut[..<space] + "…"
    }
    return cut + "…"
  }
}
