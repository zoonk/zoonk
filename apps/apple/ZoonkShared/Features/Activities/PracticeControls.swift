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
