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

  static var practiceFirst: TutorSuggestion {
    TutorSuggestion(
      id: "first",
      label: String(
        localized: "What should I practice first?", table: "Tutor",
        comment: "A question to the buddy about a mock exam, sent with one tap"))
  }

  /// Main's one-tap questions about a practice or checkpoint call, the first two that apply: a goal
  /// not got across, a better way to say a line, a word to practice saying, then what's next. A
  /// call without feedback asks only how to go about it.
  static func call(hasFeedback: Bool, missedGoal: Bool, betterWay: Bool, word: String?)
    -> [TutorSuggestion]
  {
    guard hasFeedback else {
      return [
        TutorSuggestion(
          id: "approach",
          label: String(localized: "How could I approach this situation?", table: "Tutor"))
      ]
    }

    let applying: [TutorSuggestion?] = [
      missedGoal
        ? TutorSuggestion(
          id: "goals",
          label: String(
            localized: "Why didn't I get every goal across?", table: "Tutor",
            comment:
              "A question the learner can send their study buddy after a call where they didn't say everything the call's goals asked for."
          ))
        : nil,
      betterWay
        ? TutorSuggestion(
          id: "better",
          label: String(
            localized: "How else could I say it?", table: "Tutor",
            comment:
              "A question the learner can send their study buddy after a call; 'it' is the phrase the call's review suggests saying better."
          ))
        : nil,
      word.map { word in
        TutorSuggestion(
          id: "word",
          label: String(
            localized: "How do I say “\(word)”?", table: "Tutor",
            comment:
              "A question the learner can send their study buddy after a call; {word} is a word they said, in the language they're learning."
          ))
      },
      TutorSuggestion(
        id: "next", label: String(localized: "What should I practice next?", table: "Tutor")),
    ]

    return Array(applying.compactMap(\.self).prefix(2))
  }

  /// Main's one-tap questions about a speaking mock or an exam task: why the estimate came out as
  /// it did, when there is one, then what to practice first.
  static func speaking(graded: Bool) -> [TutorSuggestion] {
    let estimate = TutorSuggestion(
      id: "estimate", label: String(localized: "Why did I get this estimate?", table: "Tutor"))

    return graded ? [estimate, .practiceFirst] : [.practiceFirst]
  }
}

extension TutorScope {
  var panelDescription: Text {
    switch self {
    case .plan:
      Text(
        "Ask questions about your plan", tableName: "Tutor",
        comment: "What the buddy's panel is about")
    case .subject(_, _, true):
      Text("Ask questions about this module", tableName: "Tutor")
    case .subject:
      Text(
        "Ask questions about this subject", tableName: "Tutor",
        comment: "What the buddy's panel is about: a subject of the learner's exam")
    case .chapter:
      Text(
        "Ask questions about this chapter", tableName: "Tutor",
        comment: "What the buddy's panel is about")
    case .mock:
      Text(
        "Ask questions about this mock exam", tableName: "Tutor",
        comment: "What the buddy's panel is about")
    case .lesson:
      Text(
        "Ask questions about this lesson", tableName: "Tutor",
        comment: "What the buddy's panel is about")
    case .step where isAboutCheckedAnswer, .item where isAboutCheckedAnswer:
      Text(
        "Ask about your answer", tableName: "Tutor",
        comment: "What the buddy's panel is about: a checked answer")
    case .step:
      Text(
        "Ask about this screen", tableName: "Tutor",
        comment: "What the buddy's panel is about: the lesson screen in view")
    case .item:
      Text(
        "Ask about this question", tableName: "Tutor",
        comment: "What the buddy's panel is about: a practice question")
    case .call(_, .call, _, _):
      Text("Ask questions about this call", tableName: "Tutor")
    case .call(_, .speakingMock, _, _):
      Text("Ask questions about this speaking mock", tableName: "Tutor")
    case .call(_, .task, _, _):
      Text("Ask questions about this task", tableName: "Tutor")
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
        localized: "Ask \(name) about this subject", table: "Tutor",
        comment:
          "Ask button for VoiceOver; the argument is the buddy's name, and the subject is one of the learner's exam"
      )
    case .chapter:
      String(
        localized: "Ask \(name) about this chapter", table: "Tutor",
        comment: "Ask button for VoiceOver; the argument is the buddy's name")
    case .mock:
      String(
        localized: "Ask \(name) about this mock exam", table: "Tutor",
        comment: "Ask button for VoiceOver; the argument is the buddy's name")
    case .step where isAboutCheckedAnswer, .item where isAboutCheckedAnswer:
      String(
        localized: "Ask \(name) about your answer", table: "Tutor",
        comment: "Ask button for VoiceOver; the argument is the buddy's name")
    case .lesson, .step:
      String(
        localized: "Ask \(name) about this screen", table: "Tutor",
        comment: "Ask button for VoiceOver; the argument is the buddy's name")
    case .item:
      String(
        localized: "Ask \(name) about this question", table: "Tutor",
        comment: "Ask button for VoiceOver; the argument is the buddy's name")
    case .call(_, .call, _, _):
      String(localized: "Ask \(name) about this call", table: "Tutor")
    case .call(_, .speakingMock, _, _):
      String(localized: "Ask \(name) about this speaking mock", table: "Tutor")
    case .call(_, .task, _, _):
      String(localized: "Ask \(name) about this task", table: "Tutor")
    }
  }

  /// A few questions to start with, never a list.
  var suggestions: [TutorSuggestion] {
    switch self {
    case .lesson(_, _, let suggestions), .step(_, _, _, _, let suggestions, _),
      .call(_, _, _, let suggestions):
      return suggestions
    case .chapter:
      return [
        TutorSuggestion(
          id: "after",
          label: String(
            localized: "What will I be able to do after this chapter?", table: "Tutor",
            comment: "A question to the buddy, sent with one tap"))
      ]
    case .mock:
      return [
        .practiceFirst,
        TutorSuggestion(
          id: "missed",
          label: String(
            localized: "Why did I miss these questions?", table: "Tutor",
            comment: "A question to the buddy about a mock exam, sent with one tap")),
      ]
    case .plan:
      return [
        TutorSuggestion(
          id: "today",
          label: String(
            localized: "Why am I studying this today?", table: "Tutor",
            comment: "A question to the buddy, sent with one tap")),
        TutorSuggestion(
          id: "next",
          label: String(
            localized: "What comes next?", table: "Tutor",
            comment: "A question to the buddy about the plan, sent with one tap")),
      ]
    case .subject:
      return [
        TutorSuggestion(
          id: "left",
          label: String(
            localized: "What's left to study here?", table: "Tutor",
            comment: "A question to the buddy about a subject, sent with one tap")),
        TutorSuggestion(
          id: "covered",
          label: String(
            localized: "Does my plan cover all of it?", table: "Tutor",
            comment: "A question to the buddy about a subject, sent with one tap")),
      ]
    case .item(_, _, let answered, _):
      return [
        answered
          ? TutorSuggestion(
            id: "walk",
            label: String(
              localized: "Walk me through this answer", table: "Tutor",
              comment: "A question to the buddy about a checked answer, sent with one tap"))
          : TutorSuggestion(
            id: "asking",
            label: String(
              localized: "What is this question asking?", table: "Tutor",
              comment: "A question to the buddy about a practice question, sent with one tap")),
        TutorSuggestion(
          id: "idea",
          label: String(
            localized: "What idea is this question about?", table: "Tutor",
            comment: "A question to the buddy about a practice question, sent with one tap")),
      ]
    }
  }
}

extension TutorTurn.About {
  /// Named as the conversation's scope names it: a module, or what kind of call it was.
  func label(in scope: TutorScope) -> Text {
    switch self {
    case .answer:
      Text("About your answer", tableName: "Tutor", comment: "Above a question to the buddy")
    case .call:
      switch scope.callTopic {
      case .speakingMock: Text("About this speaking mock", tableName: "Tutor")
      case .task: Text("About this task", tableName: "Tutor")
      case .call, nil: Text("About this call", tableName: "Tutor")
      }
    case .chapter:
      Text("About this chapter", tableName: "Tutor", comment: "Above a question to the buddy")
    case .item:
      Text("About this question", tableName: "Tutor", comment: "Above a question to the buddy")
    case .lesson:
      Text("About this lesson", tableName: "Tutor", comment: "Above a question to the buddy")
    case .mock:
      Text("About this mock exam", tableName: "Tutor", comment: "Above a question to the buddy")
    case .plan:
      Text("About your plan", tableName: "Tutor", comment: "Above a question to the buddy")
    case .step:
      Text(
        "About this part", tableName: "Tutor",
        comment: "Above a question to the buddy: one lesson screen")
    case .subject where scope.isModule:
      Text("About this module", tableName: "Tutor")
    case .subject:
      Text(
        "About this subject", tableName: "Tutor",
        comment: "Above a question to the buddy about a subject of the learner's exam")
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
          "Asking questions needs a subscription", table: "Tutor",
          comment: "A free learner's question to their buddy needs a subscription"))
    case .gone:
      return LimitWords(
        line: LocalizedStringResource(
          "This lesson is no longer available.", table: "Tutor",
          comment: "What the question was about no longer exists"))
    case .invalid:
      return LimitWords(
        line: LocalizedStringResource(
          "We couldn't send this question. Try again.", table: "Tutor",
          comment: "The question wasn't accepted"))
    case .signedOut:
      return LimitWords(
        line: LocalizedStringResource(
          "You've been logged out.", table: "Tutor", comment: "The session ended while asking"))
    case .conflict, .failed:
      return LimitWords(
        line: LocalizedStringResource(
          "Something went wrong. Try again.", table: "Tutor",
          comment: "A question or answer failed"))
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
    return Text("Today", tableName: "Tutor", comment: "The day of the messages below")
  }

  if let yesterday = calendar.date(byAdding: .day, value: -1, to: now),
    calendar.isDate(date, inSameDayAs: yesterday)
  {
    return Text("Yesterday", tableName: "Tutor", comment: "The day of the messages below")
  }

  return Text(
    PlanDate.momentDay(
      date, style: .dateTime.weekday(.wide).day().month(.wide), now: now, calendar: calendar))
}
