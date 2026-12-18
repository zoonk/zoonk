import Foundation

/// The events main sends from the browser (`packages/core/src/analytics/events.ts`) that the app
/// has too, with the same names and properties. The server sends the outcomes of every write.
enum AnalyticsEvent: Equatable {
  enum BillingPeriod: String {
    case monthly, yearly
  }

  enum Insight: String {
    case tip
  }

  enum PublicPage: String {
    case chapter, course, lesson
  }

  enum StudySkipSurface: String {
    case today, task, nextStop
  }

  enum WarmUpSurface: String {
    case planWait, placementWait, lessonWait
  }

  /// Main's `Onboarding Progressed` stages a client sees; the server sends the rest.
  enum OnboardingStage: Equatable {
    /// The goal's text was sent and the reply named its draft.
    case attemptLinked(attemptID: String, onboardingID: String)
    /// `question` is the core step, visible on screen.
    case questionShown(goalID: String, onboardingID: String?, question: String)
    /// The first time this visit heard the goal's run report its deck.
    case deckReceived(goalID: String, onboardingID: String?, deckID: String)
    case firstSceneVisible(goalID: String, lessonID: String)
    case firstAnswer(goalID: String, lessonID: String)
  }

  /// Main's `Generation Waited`: one stretch of a wait while it was on screen.
  struct WaitSegment: Equatable {
    /// `curriculum` for onboarding's waits, `lesson` for a lesson's.
    let contentKind: String
    let surface: String
    let startedAt: Date
    let endedAt: Date
    var goalID: String?
    /// Before the goal exists, the typed goal's attempt or its draft.
    var attemptID: String?
    var onboardingID: String?
  }

  /// A reply gap runs from the learner's microphone going quiet to the next character transcript
  /// arriving: a proxy for the wait the learner heard.
  struct CallEnded: Equatable {
    let conversationKind: LanguageConversation.KindPayload
    let delegations: Int
    let durationSeconds: Int
    let learnerTurns: Int
    let reason: LiveCall.EndReason
    let replyGapMaxMs: Int?
    let replyGapMedianMs: Int?
    let slowReplies: Int
    let talkSeconds: Int
    let unansweredTurns: Int
  }

  /// The placement tests' shared properties: which test, where it runs and the server's facts
  /// about its sitting.
  struct TestContext: Equatable {
    enum Test: String {
      case language, course, focus
    }

    enum Surface: String {
      case onboarding, plan
    }

    let goalID: String
    let test: Test
    let surface: Surface
    var part: Int?
    var parts: Int?
    var questions: Int?
    var attemptID: String?

    fileprivate var properties: [String: Any] {
      [
        "attempt_id": orNull(attemptID), "goal_id": goalID, "part": orNull(part),
        "parts": orNull(parts), "questions": orNull(questions), "surface": surface.rawValue,
        "test": test.rawValue,
      ]
    }
  }

  /// An offer row's stable id, as the test events name it.
  enum TestRow: String {
    case firstLesson = "first_lesson"
    case quick
    case testOut = "test_out"
    case notNow = "not_now"
  }

  case activityAbandoned(lessonID: String, screen: Int, stepKind: String, wrongInARow: Int)
  case activityHintAsked(lessonID: String, template: String, number: Int)
  case activityHintShown(lessonID: String, template: String, number: Int)
  case activitySolutionShown(lessonID: String, template: String)
  case activityMatchedAfterHint(lessonID: String, template: String)
  case activitySelfChecked(lessonID: String)
  case activityUsed(lessonID: String, template: String)
  case answerExplained(lessonID: String, stepKind: String, verdict: String)
  case callEnded(CallEnded)
  case generationWaited(WaitSegment)
  case goalTyped(hasAttachment: Bool, attemptID: String, submittedAt: Date)
  case homeViewed
  case hookAnswered(lessonID: String)
  case insightShown(Insight)
  case logbookViewed
  case onboardingProgressed(OnboardingStage, at: Date)
  case planLinkOpened(planID: String)
  case publicPageViewed(contentID: String, page: PublicPage)
  /// A story screen a finished task's Continue first opened: `position` of `length`, from 1.
  case storyScreenShown(length: Int, position: Int, screen: String)
  case studyBlockSkipped(kind: StudyBlockKind, surface: StudySkipSurface)
  case subscriptionCheckoutStarted(BillingPeriod)
  case subscriptionGateShown
  /// A sitting's first question this visit: `waitMs` from the visit's start, `resumed` when the
  /// sitting had answers before it.
  case testFirstQuestionShown(TestContext, questionNumber: Int, waitMs: Int, resumed: Bool)
  /// ✕ during a sitting.
  case testLeft(TestContext, questionNumber: Int)
  case testLessonStarted(TestContext, lessonID: String)
  /// Once per presentation of the offer: its rows in order and the one picked for the learner.
  case testOffered(TestContext, rows: [TestRow], preselected: TestRow)
  /// "Not now" outside onboarding; onboarding's skips are the server's.
  case testSkipped(TestContext)
  case todayViewed
  /// `position` counts from 1, the deck's first card.
  case warmUpAnswered(surface: WarmUpSurface, cardID: String, position: Int, correct: Bool)
  /// A written question's wait came on screen: `surface` is `practice` or `mock`.
  case writingPromptWaitViewed(generationID: String, surface: String)
  case warmUpShown(
    surface: WarmUpSurface, cardCount: Int, deckID: String, goalID: String?, at: Date)

  var name: String {
    switch self {
    case .activityAbandoned: "Activity Abandoned"
    case .activityHintAsked: "Activity Hint Asked"
    case .activityHintShown: "Activity Hint Shown"
    case .activitySolutionShown: "Activity Solution Shown"
    case .activityMatchedAfterHint: "Activity Matched After Hint"
    case .activitySelfChecked: "Activity Self Checked"
    case .activityUsed: "Activity Used"
    case .answerExplained: "Answer Explained"
    case .callEnded: "Call Ended"
    case .generationWaited: "Generation Waited"
    case .goalTyped: "Goal Typed"
    case .homeViewed: "Home Viewed"
    case .hookAnswered: "Hook Answered"
    case .insightShown: "Insight Shown"
    case .logbookViewed: "Logbook Viewed"
    case .onboardingProgressed: "Onboarding Progressed"
    case .planLinkOpened: "Plan Link Opened"
    case .publicPageViewed: "Public Page Viewed"
    case .storyScreenShown: "Story Screen Shown"
    case .studyBlockSkipped: "Study Block Skipped"
    case .subscriptionCheckoutStarted: "Subscription Checkout Started"
    case .subscriptionGateShown: "Subscription Gate Shown"
    case .testFirstQuestionShown: "Test First Question Shown"
    case .testLeft: "Test Left"
    case .testLessonStarted: "Test Lesson Started"
    case .testOffered: "Test Offered"
    case .testSkipped: "Test Skipped"
    case .todayViewed: "Today Viewed"
    case .warmUpAnswered: "Warm-Up Answered"
    case .warmUpShown: "Warm-Up Shown"
    case .writingPromptWaitViewed: "Writing Prompt Wait Viewed"
    }
  }

  var properties: [String: Any] {
    switch self {
    case .activityAbandoned(let lessonID, let screen, let stepKind, let wrongInARow):
      [
        "lesson_id": lessonID, "screen": screen, "step_kind": stepKind,
        "wrong_in_a_row": wrongInARow,
      ]
    case .activityHintAsked(let lessonID, let template, let number),
      .activityHintShown(let lessonID, let template, let number):
      ["lesson_id": lessonID, "template": template, "hint_number": number]
    case .activitySelfChecked(let lessonID):
      ["lesson_id": lessonID, "template": "codeRunner"]
    case .activitySolutionShown(let lessonID, let template),
      .activityMatchedAfterHint(let lessonID, let template),
      .activityUsed(let lessonID, let template):
      ["lesson_id": lessonID, "template": template]
    case .answerExplained(let lessonID, let stepKind, let verdict):
      ["lesson_id": lessonID, "step_kind": stepKind, "verdict": verdict]
    case .callEnded(let call):
      [
        "conversation_kind": call.conversationKind.analyticsName, "delegations": call.delegations,
        "duration_seconds": call.durationSeconds, "learner_turns": call.learnerTurns,
        "reason": call.reason.rawValue, "reply_gap_max_ms": orNull(call.replyGapMaxMs),
        "reply_gap_median_ms": orNull(call.replyGapMedianMs), "slow_replies": call.slowReplies,
        "talk_seconds": call.talkSeconds, "unanswered_turns": call.unansweredTurns,
      ]
    case .generationWaited(let wait):
      [
        "attempt_id": orNull(wait.attemptID), "content_kind": wait.contentKind,
        "ended_at": epochMilliseconds(wait.endedAt), "goal_id": orNull(wait.goalID),
        "milliseconds": epochMilliseconds(wait.endedAt) - epochMilliseconds(wait.startedAt),
        "onboarding_id": orNull(wait.onboardingID),
        "started_at": epochMilliseconds(wait.startedAt), "surface": wait.surface,
      ]
    case .goalTyped(let hasAttachment, let attemptID, let submittedAt):
      [
        "attempt_id": attemptID, "has_attachment": hasAttachment,
        "submitted_at": epochMilliseconds(submittedAt),
      ]
    case .onboardingProgressed(let stage, let at):
      stage.properties.merging(["at": epochMilliseconds(at)]) { first, _ in first }
    case .hookAnswered(let lessonID):
      ["lesson_id": lessonID]
    case .insightShown(let insight):
      ["insight": insight.rawValue]
    case .planLinkOpened(let planID):
      ["plan_id": planID]
    case .publicPageViewed(let contentID, let page):
      ["content_id": contentID, "page": page.rawValue]
    case .storyScreenShown(let length, let position, let screen):
      ["length": length, "position": position, "screen": screen]
    case .studyBlockSkipped(let kind, let surface):
      ["block_kind": kind.rawValue, "surface": surface.rawValue]
    case .subscriptionCheckoutStarted(let billingPeriod):
      ["billingPeriod": billingPeriod.rawValue, "plan": "plus"]
    case .testFirstQuestionShown(let test, let questionNumber, let waitMs, let resumed):
      test.properties.merging([
        "question_number": questionNumber, "resumed": resumed, "wait_ms": waitMs,
      ]) { first, _ in first }
    case .testLeft(let test, let questionNumber):
      test.properties.merging(["question_number": questionNumber]) { first, _ in first }
    case .testLessonStarted(let test, let lessonID):
      test.properties.merging(["lesson_id": lessonID]) { first, _ in first }
    case .testOffered(let test, let rows, let preselected):
      test.properties.merging([
        "preselected": preselected.rawValue,
        "rows": rows.map(\.rawValue).joined(separator: ","),
      ]) { first, _ in first }
    case .testSkipped(let test):
      test.properties.merging(["row": TestRow.notNow.rawValue]) { first, _ in first }
    case .writingPromptWaitViewed(let generationID, let surface):
      ["generation_id": generationID, "surface": surface]
    case .warmUpAnswered(let surface, let cardID, let position, let correct):
      ["card_id": cardID, "correct": correct, "position": position, "surface": surface.rawValue]
    case .warmUpShown(let surface, let cardCount, let deckID, let goalID, let at):
      [
        "at": epochMilliseconds(at), "card_count": cardCount, "deck_id": deckID,
        "goal_id": orNull(goalID), "surface": surface.rawValue,
      ]
    case .homeViewed, .logbookViewed, .subscriptionGateShown, .todayViewed:
      [:]
    }
  }

  /// A started lesson left before its end, on the screen the learner was on, as main counts it.
  static func abandonment(of state: LessonPlayerState) -> AnalyticsEvent? {
    guard state.runId != nil, state.phase != .completed else {
      return nil
    }

    let stepID = state.queue.indices.contains(state.position) ? state.queue[state.position] : nil
    let stepKind =
      state.phase == .map ? "map" : stepID.flatMap { state.steps[$0]?.kind.rawValue } ?? "unknown"

    return .activityAbandoned(
      lessonID: state.lessonId, screen: state.position + 1, stepKind: stepKind,
      wrongInARow: wrongInARow(state))
  }

  /// Wrong verdicts since the last right one, counting each screen seen by its latest verdict that
  /// counts.
  private static func wrongInARow(_ state: LessonPlayerState) -> Int {
    var latestFirst: [String] = []

    for stepID in state.queue.prefix(state.position + 1).reversed()
    where !latestFirst.contains(stepID) {
      latestFirst.append(stepID)
    }

    let verdicts = latestFirst.compactMap(state.countedVerdict)

    return verdicts.firstIndex(of: true) ?? verdicts.count
  }
}

extension AnalyticsEvent.OnboardingStage {
  fileprivate var properties: [String: Any] {
    switch self {
    case .attemptLinked(let attemptID, let onboardingID):
      [
        "attempt_id": attemptID, "goal_id": NSNull(), "onboarding_id": onboardingID,
        "stage": "attempt_linked",
      ]
    case .questionShown(let goalID, let onboardingID, let question):
      [
        "goal_id": goalID, "onboarding_id": orNull(onboardingID), "question": question,
        "stage": "question_shown",
      ]
    case .deckReceived(let goalID, let onboardingID, let deckID):
      [
        "deck_id": deckID, "goal_id": goalID, "onboarding_id": orNull(onboardingID),
        "stage": "deck_received",
      ]
    case .firstSceneVisible(let goalID, let lessonID):
      ["goal_id": goalID, "lesson_id": lessonID, "stage": "first_scene_visible"]
    case .firstAnswer(let goalID, let lessonID):
      ["goal_id": goalID, "lesson_id": lessonID, "stage": "first_answer"]
    }
  }
}

/// The epoch milliseconds main's events carry their times in.
private func epochMilliseconds(_ date: Date) -> Int {
  Int((date.timeIntervalSince1970 * 1000).rounded())
}

extension AnalyticsEvent.BillingPeriod {
  init(productID: String) {
    self = productID == AppStoreSubscriptionProduct.plusYearly ? .yearly : .monthly
  }
}

extension AnalyticsEvent.Insight {
  init?(_ insight: MemoryInsight) {
    switch insight.kind {
    case .tip: self = .tip
    case .unrecognized: return nil
    }
  }
}

extension LanguageConversation.KindPayload {
  /// Core's `ConversationKind` in analytics.
  fileprivate var analyticsName: String {
    switch self {
    case .practice: "practice"
    case .checkpoint: "checkpoint"
    case .speakingMock: "speaking_mock"
    case .examSpeaking: "exam_speaking"
    case .unrecognized: "unknown"
    }
  }
}

/// One visit to a test, for its sittings' first questions: when the wait for one began (the visit,
/// or the learner's start or "Keep going" in it), and whether the question picks up a sitting
/// opened before. Main's `useTestAnalytics` visit.
struct TestVisit {
  private var since = ContinuousClock.now
  private var startedHere = false
  private var said: String?

  /// The learner started or continued a sitting: the wait for its first question begins.
  mutating func started() {
    startedHere = true
    since = .now
  }

  /// The first question this visit shows of `sitting` (a part, or a sitting of questions), once.
  mutating func firstQuestion(
    _ context: AnalyticsEvent.TestContext, number: Int, sitting: String
  ) -> AnalyticsEvent? {
    guard said != sitting else { return nil }
    said = sitting
    let waited = since.duration(to: .now).components

    return .testFirstQuestionShown(
      context, questionNumber: number,
      waitMs: Int(waited.seconds * 1000 + waited.attoseconds / 1_000_000_000_000_000),
      resumed: !startedHere)
  }
}
