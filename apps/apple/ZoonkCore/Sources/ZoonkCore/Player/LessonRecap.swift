import Foundation

/// Main's "From the lesson": the screen a question comes after, to read again beside it.
public struct LessonRecap: Equatable {
  public let step: LessonStep
  /// The sentence the question rests on, once it's missed, when the lesson writer quoted it from
  /// this screen word for word.
  public let mark: String?
}

extension LessonPlayerEngine {
  /// None where "Explain first" can bring the explanation instead.
  public var recap: LessonRecap? {
    guard let question = currentStep, !question.isRead,
      [.activity, .check, .hook, .typedAnswer].contains(question.kind),
      explanationsAfterCurrent.isEmpty
    else {
      return nil
    }

    let isChecked = phase == .feedback && currentResult != nil

    // Nothing offers help with a try on a tool before it's made.
    guard question.handsOn == nil || isChecked else { return nil }

    let read = queue[..<position].compactMap { steps[$0] }.filter(\.isRecapped)
      .sorted { $0.position < $1.position }

    // A screen written after the question was written knowing it and may answer it.
    guard
      let step = read.last(where: { $0.position < question.position })
        ?? (isChecked ? read.first { $0.position > question.position } : nil)
    else {
      return nil
    }

    guard isChecked || !step.holdsAnswers else { return nil }

    let isMissed = isChecked && currentResult?.isCorrect == false
    return LessonRecap(step: step, mark: isMissed ? question.basisQuote(on: step) : nil)
  }
}

extension LessonStep {
  fileprivate var isRecapped: Bool {
    switch content {
    case .explanation, .workedExample: true
    default: false
    }
  }

  /// A language lesson's tip is made of the lines its questions ask the learner to remember.
  fileprivate var holdsAnswers: Bool {
    guard case .explanation(let explanation) = content else { return false }
    return explanation.tip != nil
  }

  fileprivate func basisQuote(on recapped: LessonStep) -> String? {
    let basis: LessonBasis? =
      switch content {
      case .check(let check): check.basis
      case .typedAnswer(let typed): typed.basis
      default: nil
      }

    return basis?.position == recapped.position ? basis?.quote : nil
  }
}
