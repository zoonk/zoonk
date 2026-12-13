import SwiftUI

extension LessonTutor {
  static let buddy = LessonTutor { scope, isBeside in
    AnyView(
      TutorPanel(
        scope: TutorScope(scope), quote: scope.quote, isPane: isBeside,
        draft: scope.startingOffer.map { offer in
          TutorDraft(
            suggestion: TutorSuggestion(offer.suggestion), offer: offer.id,
            sendsAtOnce: offer.sendsAtOnce)
        }))
  }
}

extension TutorSuggestion {
  init(_ suggestion: Components.Schemas.LessonTutorSuggestion) {
    self.init(
      id: suggestion.id.rawValue, label: suggestion.label,
      lessonSuggestionID: suggestion.id.rawValue)
  }
}

extension TutorScope {
  /// Mirrors main's lesson tutor context: the screen in view, its checked answer once the result
  /// shows, or the whole lesson when no screen is in view.
  init(_ scope: LessonTutorScope) {
    let bundle =
      Bundle.main.url(forResource: scope.language, withExtension: "lproj")
      .flatMap(Bundle.init(url:)) ?? .main
    let shared = scope.suggestions.map(TutorSuggestion.init)
    let suggestions =
      if scope.answer != nil {
        [TutorSuggestion.walkThroughAnswer(in: bundle)]
          + shared.filter { $0.lessonSuggestionID == "simpler" }
      } else {
        shared + (scope.asksWhy ? [.whyStudying(in: bundle)] : [])
      }

    if let stepId = scope.stepId, let stepNumber = scope.stepNumber {
      self = .step(
        lessonId: scope.lessonId, stepId: stepId, stepNumber: stepNumber, answer: scope.answer,
        suggestions: suggestions)
    } else {
      self = .lesson(lessonId: scope.lessonId, stepIds: scope.stepIds, suggestions: suggestions)
    }
  }
}
