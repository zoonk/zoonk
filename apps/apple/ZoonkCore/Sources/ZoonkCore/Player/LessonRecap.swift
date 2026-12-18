import Foundation

/// Main's "From the lesson": the screen a question comes after, to read again beside it.
public struct LessonRecap: Equatable {
  public let step: LessonStep
  /// The sentence the question rests on, once it's missed, when the lesson writer quoted it from
  /// this screen word for word.
  public let mark: String?
}

extension LessonPlayerEngine {
  public var recap: LessonRecap? {
    guard let question = currentStep, !question.isRead,
      [.activity, .check, .hook, .typedAnswer].contains(question.kind)
    else {
      return nil
    }

    let read = queue[..<position].compactMap { steps[$0] }.filter(\.isRecapped)
      .sorted { $0.position < $1.position }
    let isChecked = phase == .feedback && currentResult != nil

    // A screen written after the question was written knowing it and may answer it.
    guard
      let step = read.last(where: { $0.position < question.position })
        ?? (isChecked ? read.first { $0.position > question.position } : nil)
    else {
      return nil
    }

    let isMissed = isChecked && currentResult?.isCorrect == false
    return LessonRecap(step: step, mark: isMissed ? question.basisQuote(on: step) : nil)
  }
}

extension LessonPlayerEngine {
  /// Main's `getExplanationsAfter`: the screens that explain this question come right after it (a
  /// decision tried first), so the screen before it isn't offered beside it yet.
  public var explanationsFollow: Bool {
    guard let question = currentStep, queue.indices.contains(position + 1),
      let next = steps[queue[position + 1]], next.isExplaining
    else {
      return false
    }

    return question.skillId == nil || next.skillId == nil || question.skillId == next.skillId
  }
}

extension LessonStep {
  fileprivate var isRecapped: Bool {
    switch content {
    case .explanation, .workedExample: true
    default: false
    }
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
