import Foundation

extension LessonStep {
  var requestsFeedback: Bool {
    guard case .activity(let content) = self.content else { return false }
    return content.tool?.requestsFeedback == true
  }
}

extension ActivityStepContent {
  var renderer: ActivityRenderer? { ActivityRendererRegistry.app.renderer(for: template) }

  var usesControls: Bool {
    guard practice != nil, case .numeric = check else { return false }
    return renderer?.reading != nil
  }

  func reading(_ answer: ActivityAnswer?) -> Double? {
    renderer?.reading?(self, answer)
  }
}

extension LessonPlayerState {
  var practiceAdvance: (title: LocalizedStringResource, answer: ActivityAnswer)? {
    guard practiceView == .exercise, phase == .playing,
      case .activity(let content) = currentStep?.content,
      let title = content.renderer?.advanceTitle
    else { return nil }
    let answer: ActivityAnswer? =
      if case .activity(let current) = currentAnswer { current } else { nil }
    guard let next = content.tool?.advance(answer) else { return nil }
    return (title, next)
  }
}
