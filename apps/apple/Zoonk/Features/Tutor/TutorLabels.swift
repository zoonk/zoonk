import SwiftUI

extension LearnerSummary {
  var buddyDisplayName: String {
    Zoonk.buddyName(kind: buddy.kind, name: buddyName)
  }
}

extension LearnerSummaryStore {
  var buddyDisplayName: String {
    summary.value?.buddyDisplayName ?? BuddyKind.zu.name
  }
}

extension TutorSuggestion {
  /// A lesson's own suggestions where the lesson wasn't read, such as a drill's screen of ideas.
  /// Main words them in the app's language too, and the server stores the question in its own
  /// words whatever the label says.
  static var lesson: [TutorSuggestion] {
    let ids: [Components.Schemas.CreateLessonQuestionRequest.SuggestionPayload] = [
      .simpler, .deeper, .example,
    ]

    return ids.map { id in
      let label =
        switch id {
        case .simpler: String(localized: "Explain it more simply", table: "Tutor")
        case .deeper: String(localized: "I want to go deeper", table: "Tutor")
        case .example: String(localized: "Give me another example", table: "Tutor")
        }

      return TutorSuggestion(id: id.rawValue, label: label, lessonSuggestionID: id.rawValue)
    }
  }

  /// A lesson a narrow goal needs: sent as the learner's own question, so it's answered for their
  /// goal and never shared.
  static var whyStudying: TutorSuggestion {
    TutorSuggestion(
      id: "why", label: String(localized: "Why am I studying this?", table: "Tutor"))
  }

  static var walkThroughAnswer: TutorSuggestion {
    TutorSuggestion(
      id: "walk",
      label: String(localized: "Walk me through this answer", table: "Tutor"))
  }
}

extension TutorScope {
  var panelDescription: Text {
    switch self {
    case .plan:
      Text(
        "Ask questions about your plan", tableName: "Tutor")
    case .subject(_, _, true):
      Text("Ask questions about this module", tableName: "Tutor")
    case .subject:
      Text(
        "Ask questions about this subject", tableName: "Tutor")
    case .chapter:
      Text(
        "Ask questions about this chapter", tableName: "Tutor")
    case .mock:
      Text(
        "Ask questions about this mock exam", tableName: "Tutor")
    case .lesson:
      Text(
        "Ask questions about this lesson", tableName: "Tutor")
    case .step where isAboutCheckedAnswer, .item where isAboutCheckedAnswer:
      Text(
        "Ask about your answer", tableName: "Tutor")
    case .step:
      Text(
        "Ask about this screen", tableName: "Tutor")
    case .item:
      Text(
        "Ask about this question", tableName: "Tutor")
    }
  }

  func askLabel(_ name: String) -> String {
    switch self {
    case .plan:
      String(
        localized: "Ask \(name) about your plan", table: "Tutor",
        comment: "Ask button for VoiceOver; the argument is the buddy's name")
    case .subject(_, _, true):
      String(localized: "Ask \(name) about this module", table: "Tutor")
    case .subject:
      String(
        localized: "Ask \(name) about this subject", table: "Tutor"
      )
    case .chapter:
      String(
        localized: "Ask \(name) about this chapter", table: "Tutor")
    case .mock:
      String(
        localized: "Ask \(name) about this mock exam", table: "Tutor")
    case .step where isAboutCheckedAnswer, .item where isAboutCheckedAnswer:
      String(
        localized: "Ask \(name) about your answer", table: "Tutor")
    case .lesson, .step:
      String(
        localized: "Ask \(name) about this screen", table: "Tutor")
    case .item:
      String(
        localized: "Ask \(name) about this question", table: "Tutor")
    }
  }

  /// A few questions to start with, never a list.
  var suggestions: [TutorSuggestion] {
    switch self {
    case .step(_, _, _, _?, let suggestions, _):
      return [.walkThroughAnswer] + suggestions.filter { $0.lessonSuggestionID == "simpler" }
    case .lesson(_, _, let suggestions), .step(_, _, _, _, let suggestions, _):
      return suggestions
    case .chapter:
      return [
        TutorSuggestion(
          id: "after",
          label: String(
            localized: "What will I be able to do after this chapter?", table: "Tutor"))
      ]
    case .mock:
      return [
        TutorSuggestion(
          id: "first",
          label: String(
            localized: "What should I practice first?", table: "Tutor")),
        TutorSuggestion(
          id: "missed",
          label: String(
            localized: "Why did I miss these questions?", table: "Tutor")),
      ]
    case .plan:
      return [
        TutorSuggestion(
          id: "today",
          label: String(
            localized: "Why am I studying this today?", table: "Tutor")),
        TutorSuggestion(
          id: "next",
          label: String(
            localized: "What comes next?", table: "Tutor")),
      ]
    case .subject:
      return [
        TutorSuggestion(
          id: "left",
          label: String(
            localized: "What's left to study here?", table: "Tutor")),
        TutorSuggestion(
          id: "covered",
          label: String(
            localized: "Does my plan cover all of it?", table: "Tutor")),
      ]
    case .item(_, _, let answered, _):
      return [
        answered
          ? .walkThroughAnswer
          : TutorSuggestion(
            id: "asking",
            label: String(
              localized: "What is this question asking?", table: "Tutor")),
        TutorSuggestion(
          id: "idea",
          label: String(
            localized: "What idea is this question about?", table: "Tutor")),
      ]
    }
  }
}

extension TutorTurn.About {
  /// `module` when the conversation is about a module, as `TutorScope.subject` says.
  func label(module: Bool) -> Text {
    switch self {
    case .answer:
      Text("About your answer", tableName: "Tutor")
    case .chapter:
      Text("About this chapter", tableName: "Tutor")
    case .item:
      Text("About this question", tableName: "Tutor")
    case .lesson:
      Text("About this lesson", tableName: "Tutor")
    case .mock:
      Text("About this mock exam", tableName: "Tutor")
    case .plan:
      Text("About your plan", tableName: "Tutor")
    case .step:
      Text(
        "About this part", tableName: "Tutor")
    case .subject where module:
      Text("About this module", tableName: "Tutor")
    case .subject:
      Text(
        "About this subject", tableName: "Tutor")
    }
  }
}

extension TutorFailure {
  /// A limit reads as every other limit, its day read at `now`; the rest are one line.
  func words(now: Date = .now) -> LimitWords {
    switch self {
    case .signUpRequired:
      return HelpLimit.signUpRequired.words(.messages)
    case .slowDown(let until):
      return HelpLimit.slowDown(until: until).words(.messages, now: now)
    case .limit(let limit):
      return limit.words(.messages, now: now)
    case .plusRequired:
      return LimitWords(
        title: LocalizedStringResource(
          "Asking questions needs a subscription", table: "Tutor"))
    case .gone:
      return LimitWords(
        line: LocalizedStringResource(
          "This lesson is no longer available.", table: "Tutor"))
    case .invalid:
      return LimitWords(
        line: LocalizedStringResource(
          "We couldn't send this question. Try again.", table: "Tutor"))
    case .signedOut:
      return LimitWords(
        line: LocalizedStringResource(
          "You've been logged out.", table: "Tutor"))
    case .conflict, .failed:
      return LimitWords(
        line: LocalizedStringResource(
          "Something went wrong. Try again.", table: "Tutor"))
    }
  }

  var message: String {
    words().said
  }

  enum Remedy {
    case createAccount
    case subscribe
    case signIn
    case tryAgain
    case none
  }

  var remedy: Remedy {
    switch self {
    case .limit(let limit) where limit.needsAccount:
      .createAccount
    case .limit(let limit) where limit.offersSubscription:
      .subscribe
    case .signUpRequired:
      .createAccount
    case .plusRequired:
      .subscribe
    case .signedOut:
      .signIn
    case .slowDown, .limit, .gone:
      .none
    case .invalid, .conflict, .failed:
      .tryAgain
    }
  }
}

func tutorDayLabel(_ date: Date, now: Date = .now) -> Text {
  let calendar = Calendar.current

  if calendar.isDate(date, inSameDayAs: now) {
    return Text("Today", tableName: "Tutor")
  }

  if let yesterday = calendar.date(byAdding: .day, value: -1, to: now),
    calendar.isDate(date, inSameDayAs: yesterday)
  {
    return Text("Yesterday", tableName: "Tutor")
  }

  return Text(
    PlanDate.momentDay(
      date, style: .dateTime.weekday(.wide).day().month(.wide), now: now, calendar: calendar))
}
