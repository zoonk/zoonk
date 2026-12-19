import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class TutorConversationTests: XCTestCase {
  func testShownOfferFollowsSubscriptionChangesWithoutLosingTheDraft() async throws {
    func offer(_ access: String) throws -> Components.Schemas.TutorToolOffer {
      let json = """
        {"kind":"mockExam","goalId":"01a11014-0000-7000-8000-000000000001","subjects":[],"access":"\(access)"}
        """
      return try JSONDecoder().decode(Components.Schemas.TutorToolOffer.self, from: Data(json.utf8))
    }

    let cache = AppCache(session: .preview(account: .tutorTestAccount))
    let api = TutorAPIStub()
    var turn = TutorTurn.fixture(id: "mock")
    turn.toolOffer = try offer("plusRequired")
    api.thread.turns = [turn]
    let conversation = TutorStore(api: api, cache: cache)
      .conversation(.plan(goalId: "goal", conversationId: "conversation"))
    conversation.thread.beginViewing()
    defer { conversation.thread.endViewing() }
    await conversation.thread.load()
    conversation.draft = "What about math?"

    for access in ["open", "plusRequired"] {
      let expected = try offer(access)
      api.thread.turns[0].toolOffer = expected
      cache.invalidate([.userSubscription])
      try await waitForTestCondition { conversation.turns.first?.toolOffer == expected }
      XCTAssertEqual(conversation.draft, "What about math?")
    }
  }

  func testSendingStreamsTheAnswerInPlace() async {
    let api = TutorAPIStub(answers: [[.text("An orbit "), .text("is a path."), .finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "What is an orbit?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.map(\.question), ["What is an orbit?"])
    XCTAssertEqual(conversation.turns.first?.answer, "An orbit is a path.")
    XCTAssertEqual(conversation.turns.first?.status, .completed)
    XCTAssertEqual(conversation.draft, "")
    XCTAssertNil(conversation.answeringID)
    XCTAssertTrue(conversation.canAsk)
  }

  func testPreparedSuggestionWaitsAndGoesByItsIDOnlyWhileUnchanged() async {
    let api = TutorAPIStub(answers: [[.text("Sure."), .finish], [.text("Sure."), .finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")
    let offer = TutorDraft(suggestion: simpler, offer: UUID())

    conversation.prepare(offer)

    XCTAssertEqual(conversation.draft, "Explain it more simply")
    XCTAssertTrue(api.suggestions.isEmpty, "a prepared suggestion is never asked on its own")

    await conversation.send()
    conversation.prepare(TutorDraft(suggestion: simpler, offer: UUID()))
    conversation.draft = "Explain it with an example"
    conversation.prepare(offer)

    XCTAssertEqual(conversation.draft, "Explain it with an example", "an offer is prepared once")

    await conversation.send()

    XCTAssertEqual(api.suggestions, ["simpler", nil])
  }

  func testSavedAnswerReplacesTheStreamedTextAndEnablesLinks() async {
    let api = TutorAPIStub(answers: [
      [.text("See [Plan](https://evil.example)"), .savedAnswer("See your plan."), .finish]
    ])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Where is my plan?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.first?.answer, "See your plan.")
    XCTAssertEqual(conversation.turns.first?.linksVerified, true)
  }

  func testRefusedAnswerHoldsSending() async {
    let limit = TutorFailure.limit(.limitReached(period: .day, tier: .free))
    let api = TutorAPIStub(answers: [], answerFailure: limit)
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "One more?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.first?.status, .failed)
    XCTAssertEqual(conversation.limit, limit)
    XCTAssertFalse(conversation.canAsk)
  }

  /// A question the limit refuses isn't saved: its words wait in the composer, and Send is back
  /// once a short break is over.
  func testARefusedQuestionWaitsInTheComposerUntilTheLimitLifts() async {
    let over = Date(timeIntervalSince1970: 1_795_339_800)
    let slowDown = TutorFailure.slowDown(until: over)
    let api = TutorAPIStub(askFailures: [slowDown], answers: [[.finish]])
    let conversation = makeConversation(api: api)
    conversation.now = { over.addingTimeInterval(-30) }
    await conversation.thread.load()

    conversation.draft = "Why does it fall?"
    await conversation.send()

    XCTAssertTrue(conversation.turns.isEmpty)
    XCTAssertEqual(conversation.draft, "Why does it fall?")
    XCTAssertEqual(conversation.limit, slowDown)
    XCTAssertEqual(
      slowDown.words(now: over.addingTimeInterval(-30)).said,
      "Take a short break. You can try again in 30 seconds.")
    XCTAssertFalse(conversation.canSendDraft)
    XCTAssertFalse(conversation.isShortBreakOver)

    conversation.now = { over }

    XCTAssertNil(conversation.limit)
    XCTAssertTrue(conversation.canSendDraft)
    XCTAssertTrue(conversation.isShortBreakOver, "the composer says sending is back")
    await conversation.send()

    XCTAssertEqual(conversation.turns.map(\.question), ["Why does it fall?"])
    XCTAssertFalse(conversation.isShortBreakOver)
  }

  func testARefusedSuggestionLeavesTheComposerEmpty() async {
    let limit = TutorFailure.limit(.limitReached(period: .day, tier: .free))
    let api = TutorAPIStub(askFailures: [limit])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    await conversation.send(TutorSuggestion(id: "simpler", label: "Explain it more simply"))

    XCTAssertEqual(conversation.draft, "")
    XCTAssertEqual(conversation.limit, limit)
    XCTAssertFalse(conversation.canAsk)
  }

  /// Once a monthly cap's day has come, the composer is back and sending asks the server again.
  func testARefusalWhoseDayCameGivesTheComposerBack() async {
    let opens = Date(timeIntervalSince1970: 1_795_339_800)
    let limit = TutorFailure.limit(.usedUp(tier: .free, availableAt: opens))
    let api = TutorAPIStub(askFailures: [limit])
    let conversation = makeConversation(api: api)
    conversation.now = { opens.addingTimeInterval(-60) }
    await conversation.thread.load()

    conversation.draft = "One more?"
    await conversation.send()

    XCTAssertEqual(conversation.limit, limit)
    XCTAssertFalse(conversation.canAsk)

    conversation.now = { opens }

    XCTAssertNil(conversation.limit)
    XCTAssertTrue(conversation.canSendDraft)
    await conversation.send()

    XCTAssertEqual(api.requestIDs.count, 2)
    XCTAssertEqual(conversation.turns.last?.question, "One more?")
  }

  func testAnEmptyAnswerCanBeRetriedAfterAskingSomethingElse() async {
    let api = TutorAPIStub(answers: [[], [.text("Yes."), .finish], [.text("Hello!"), .finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Hello?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.first?.status, .failed)
    let first = conversation.turns[0].id
    XCTAssertEqual(conversation.answerFailures[first], .failed)
    conversation.draft = "Is this an orbit?"
    XCTAssertTrue(conversation.canSendDraft)
    api.beforeAsk = { XCTAssertFalse(conversation.canRetry(first)) }
    await conversation.send()
    api.beforeAsk = nil
    XCTAssertEqual(conversation.turns.map(\.status), [.failed, .completed])

    await conversation.retryAnswer(first)
    XCTAssertEqual(conversation.turns.map(\.answer), ["Hello!", "Yes."])
    XCTAssertEqual(api.requestIDs.count, 2)
  }

  func testAnAnswerCutShortShowsTheAnswerTheServerSaved() async {
    let api = TutorAPIStub(answers: [[.text("See [Plan](https://evil.example)")]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Where is my plan?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.first?.answer, "Answer")
    XCTAssertEqual(conversation.turns.first?.status, .completed)
  }

  func testAnAnswerCutShortWhileTheServerStillWritesItKeepsWhatCame() async {
    let api = TutorAPIStub(answers: [[.text("See [Plan](https://evil.example)")]])
    api.questionStatus = .running
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Where is my plan?"
    await conversation.send()
    await conversation.checkAgain(conversation.turns[0].id)

    XCTAssertEqual(conversation.turns.first?.answer, "See [Plan](https://evil.example)")
    XCTAssertEqual(conversation.turns.first?.status, .running, "so it can be checked again")
    XCTAssertEqual(conversation.turns.first?.linksVerified, false)

    api.questionStatus = .completed
    await conversation.checkAgain(conversation.turns[0].id)
    XCTAssertEqual(conversation.turns.first?.answer, "Answer", "the saved answer, once there")
  }

  func testCheckingAgainWithAnExpiredSessionSignsOut() async {
    let session = SessionStore.preview(account: .tutorTestAccount)
    let api = TutorAPIStub(answers: [[.text("See [Plan](https://evil.example)")]])
    api.questionStatus = .running
    let conversation = TutorStore(api: api, cache: AppCache(session: session))
      .conversation(.plan(goalId: "goal", conversationId: "conversation"))
    await conversation.thread.load()

    conversation.draft = "Where is my plan?"
    await conversation.send()
    api.questionFailure = APIError.unauthorized
    await conversation.checkAgain(conversation.turns[0].id)

    XCTAssertNil(session.authenticatedSession)
  }

  func testAnAnswerThatArrivedWhileItsReadFailedStaysAnswered() async {
    let api = TutorAPIStub(answers: [[.text("See [Plan](https://evil.example)")]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    api.thread = TutorThreadPage(
      turns: [.fixture(id: "question-1", question: "Where is my plan?")], hasMore: false,
      nextCursor: nil)
    api.questionFailure = APIError.network
    api.beforeQuestion = { await conversation.thread.refresh() }

    conversation.draft = "Where is my plan?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.first?.status, .completed)
    XCTAssertEqual(conversation.turns.first?.answer, "Answer")
  }

  func testAnAnswerCutShortThatCantBeReadAgainFailsAndKeepsItsText() async {
    let api = TutorAPIStub(answers: [[.text("See [Plan](https://evil.example)")]])
    api.questionFailure = APIError.network
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Where is my plan?"
    await conversation.send()

    XCTAssertEqual(conversation.turns.first?.answer, "See [Plan](https://evil.example)")
    XCTAssertEqual(conversation.turns.first?.status, .failed)
    XCTAssertEqual(conversation.turns.first?.linksVerified, false)
  }

  func testRetryingAFailedAnswerStreamsItAgain() async {
    let api = TutorAPIStub(answers: [[], [.text("Here it is."), .finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Hello?"
    await conversation.send()
    await conversation.retryAnswer(conversation.turns[0].id)

    XCTAssertEqual(conversation.turns.first?.answer, "Here it is.")
    XCTAssertEqual(conversation.turns.first?.status, .completed)
    XCTAssertTrue(conversation.answerFailures.isEmpty)
  }

  func testQuestionWhoseReplyNeverCameIsSentAgainWithItsRequestID() async {
    let api = TutorAPIStub(askFailures: [APIError.network], answers: [[.text("Yes."), .finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "Is it saved?"
    await conversation.send()

    XCTAssertEqual(conversation.askFailure, .failed)
    XCTAssertEqual(conversation.draft, "Is it saved?")

    await conversation.send()

    XCTAssertEqual(api.requestIDs.count, 2)
    XCTAssertEqual(api.requestIDs[0], api.requestIDs[1])
    XCTAssertEqual(conversation.turns.first?.answer, "Yes.")
  }

  func testANewBuddyConversationReadsNothingAndKeepsItsIDsThroughARetry() async {
    let api = TutorAPIStub(askFailures: [APIError.network], answers: [[.text("Yes."), .finish]])
    let store = TutorStore(
      api: api, cache: AppCache(session: .preview(account: .tutorTestAccount)))
    let scope = TutorScope.plan(goalId: "goal", conversationId: "new")
    let conversation = store.conversation(scope, isNew: true)
    await conversation.thread.load()

    XCTAssertEqual(api.threadReads, 0, "a conversation the app just named has nothing to read")
    XCTAssertTrue(conversation.canAsk)

    conversation.draft = "Where do I start?"
    await conversation.send()
    await conversation.send()

    XCTAssertEqual(api.askedScopes, [scope, scope])
    XCTAssertEqual(api.requestIDs.count, 2)
    XCTAssertEqual(api.requestIDs[0], api.requestIDs[1])
    XCTAssertFalse(conversation.isNew)
    XCTAssertEqual(conversation.turns.first?.answer, "Yes.")
  }

  func testABuddySendRefreshesTheGoalsConversations() async {
    let cache = AppCache(session: .preview(account: .tutorTestAccount))
    let list: Resource<Int> = cache.resource(
      audience: .signedIn, domains: [.buddyConversations]
    ) { _ in 1 }
    await list.load()
    let conversation = TutorStore(api: TutorAPIStub(answers: [[.finish]]), cache: cache)
      .conversation(.plan(goalId: "goal", conversationId: "new"), isNew: true)
    await conversation.thread.load()

    conversation.draft = "What's next?"
    await conversation.send()

    XCTAssertTrue(list.isInvalidated)
  }

  func testAnOfferKeepsWhatTheLearnerTypedWhileTheThreadLoaded() async {
    let api = TutorAPIStub(
      thread: TutorThreadPage(
        turns: [.fixture(id: "unanswered", status: .failed)], hasMore: false, nextCursor: nil))
    let conversation = makeConversation(api: api)
    api.beforeThread = { conversation.draft = "Why is it bigger?" }
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")

    await conversation.ask(TutorDraft(suggestion: simpler, offer: UUID()))

    XCTAssertEqual(conversation.draft, "Why is it bigger?")
    XCTAssertTrue(api.suggestions.isEmpty)
  }

  func testAnOfferWaitsWhileAnEarlierQuestionIsUnsent() async {
    let api = TutorAPIStub(askFailures: [APIError.network])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    conversation.draft = "Is it saved?"
    await conversation.send()
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")

    await conversation.ask(TutorDraft(suggestion: simpler, offer: UUID()))

    XCTAssertEqual(api.requestIDs.count, 1, "the unsent question isn't sent again on its own")
    XCTAssertTrue(conversation.hasUnsentQuestion)
  }

  func testAnOfferTheServerTurnsAwayWaitsInTheComposerWithItsSuggestion() async {
    let api = TutorAPIStub(askFailures: [TutorFailure.conflict], answers: [[.finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    api.thread = TutorThreadPage(
      turns: [.fixture(id: "elsewhere", status: .running)], hasMore: false, nextCursor: nil)
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")

    await conversation.ask(TutorDraft(suggestion: simpler, offer: UUID(), sendsAtOnce: true))

    XCTAssertEqual(conversation.turns.map(\.id), ["elsewhere"])
    XCTAssertEqual(conversation.draft, "Explain it more simply")

    api.thread = TutorThreadPage(
      turns: [.fixture(id: "elsewhere")], hasMore: false, nextCursor: nil)
    await conversation.thread.refresh()
    await conversation.send()

    XCTAssertEqual(api.suggestions, ["simpler", "simpler"])
  }

  func testAnOfferTheServerTurnsAwayKeepsWhatTheLearnerTypedMeanwhile() async {
    let api = TutorAPIStub(askFailures: [TutorFailure.conflict])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    api.beforeAsk = { conversation.draft = "What's a cell wall?" }
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")

    await conversation.ask(TutorDraft(suggestion: simpler, offer: UUID(), sendsAtOnce: true))

    XCTAssertEqual(conversation.draft, "What's a cell wall?")
  }

  func testAQuestionSentWhileARefusedOfferRereadsTheThreadKeepsItsWords() async {
    let api = TutorAPIStub(askFailures: [TutorFailure.conflict, TutorFailure.conflict])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    let typed = TypedDuringReread()
    api.beforeAsk = {
      if api.requestIDs.count == 1 {
        conversation.draft = "What's a cell wall?"
      } else {
        await withTestVoidContinuation { typed.held = $0 }
      }
    }
    api.beforeThread = {
      api.beforeThread = nil

      guard conversation.canSendDraft else { return }

      typed.send = Task { await conversation.send() }

      _ = try? await waitForTestCondition("Fixture state did not arrive") { !(typed.held == nil) }
    }
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")

    await conversation.ask(TutorDraft(suggestion: simpler, offer: UUID(), sendsAtOnce: true))
    typed.held?.resume()
    await typed.send?.value

    XCTAssertEqual(
      api.suggestions, ["simpler", nil], "the typed question went out during the read")
    XCTAssertEqual(conversation.draft, "What's a cell wall?")
  }

  /// A lesson's Ask moves between a pane and a sheet as the window crosses the spread's width: the
  /// panel that left asks nothing, and the one drawn in its place asks the offer, once.
  func testAnOfferAPanelDrawnAgainTakesOverIsAskedOnce() async {
    let api = TutorAPIStub()
    let conversation = makeConversation(api: api)
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")
    let draft = TutorDraft(suggestion: simpler, offer: UUID(), sendsAtOnce: true)
    var left: Task<Void, Never>?
    var drawnAgain: Task<Void, Never>?
    api.beforeThread = {
      api.beforeThread = nil
      drawnAgain = Task { await conversation.ask(draft) }
      left?.cancel()
    }

    left = Task { await conversation.ask(draft) }
    await left?.value
    await drawnAgain?.value

    XCTAssertEqual(api.suggestions, ["simpler"])
  }

  /// Narrowed, Ask leaves the lesson's side without a sheet; widened again, it's back and asks.
  func testAnOfferWhosePanelLeftIsAskedWhenItsPanelComesBack() async {
    let api = TutorAPIStub()
    let conversation = makeConversation(api: api)
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")
    let draft = TutorDraft(suggestion: simpler, offer: UUID(), sendsAtOnce: true)
    var left: Task<Void, Never>?
    api.beforeThread = {
      api.beforeThread = nil
      left?.cancel()
    }

    left = Task { await conversation.ask(draft) }
    await left?.value
    XCTAssertTrue(api.suggestions.isEmpty, "Nothing is asked while no panel shows")

    await conversation.ask(draft)

    XCTAssertEqual(api.suggestions, ["simpler"])
  }

  func testAQuestionShowsAsSentAtOnceAndGoesBackToTheComposerIfItFails() async {
    let api = TutorAPIStub(askFailures: [APIError.network, APIError.network])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    api.beforeAsk = {
      XCTAssertEqual(conversation.asking?.question, "Is it saved?")
      XCTAssertEqual(conversation.draft, "")
    }

    conversation.draft = "Is it saved? "
    await conversation.send()

    XCTAssertNil(conversation.asking)
    XCTAssertEqual(conversation.draft, "Is it saved? ")

    api.beforeAsk = { conversation.draft = "Never mind" }
    await conversation.send()

    XCTAssertEqual(api.requestIDs.count, 2)
    XCTAssertEqual(conversation.draft, "Never mind", "what the learner typed meanwhile stays")
  }

  func testALostSuggestionWaitsInTheComposerToBeSentAgain() async {
    let api = TutorAPIStub(askFailures: [APIError.network])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")

    await conversation.send(simpler)

    XCTAssertTrue(conversation.hasUnsentQuestion, "no other suggestion is offered meanwhile")
    XCTAssertEqual(conversation.draft, "Explain it more simply")

    conversation.draft = ""
    XCTAssertTrue(conversation.canSendDraft, "Retry still resolves the same request")
    await conversation.send()

    XCTAssertFalse(conversation.hasUnsentQuestion)
    XCTAssertEqual(Set(api.requestIDs).count, 1, "sent again as the same question")
    XCTAssertEqual(api.suggestions, ["simpler", "simpler"])
  }

  func testAnswerForASessionThatEndedIsDropped() async {
    let session = SessionStore.preview(account: .tutorTestAccount)
    let api = TutorAPIStub(answers: [[.text("Secret."), .finish]])
    api.beforeAnswer = {
      if let current = session.authenticatedSession {
        await session.expire(current)
      }
    }
    let conversation = TutorStore(api: api, cache: AppCache(session: session))
      .conversation(.plan(goalId: "goal", conversationId: "conversation"))
    await conversation.thread.load()

    conversation.draft = "Hi"
    await conversation.send()

    XCTAssertNil(conversation.thread.value)
    XCTAssertNil(conversation.answeringID)
  }

  func testProposalFailureFollowsTheCardAcrossLayoutsOnlyForThisVisit() async throws {
    let decisions = TutorPlanDecisions()
    let held = Held()
    decisions.decide(.applied, id: "change") { _ in
      await held.wait()
      return .failed(.network)
    }
    try await held.waitUntilHeld()
    XCTAssertEqual(decisions["change"]?.isRunning, true)
    decisions.decide(.declined, id: "change") { _ in
      XCTFail("The replacement card must not send a second decision")
      return .done(())
    }
    decisions.decide(.declined, id: "other") { _ in .done(()) }
    decisions.apply(turnID: "turn") { false }
    held.release()
    try await waitForTestCondition {
      decisions["change"]?.outcome == .failed && decisions["other"]?.outcome == .saved(.declined)
        && decisions["turn"]?.outcome == .failed
    }
    decisions.leave()
    XCTAssertNil(decisions["change"])
    XCTAssertNil(decisions["other"])
    XCTAssertNil(decisions["turn"])
  }

  func testLeavingPlanKeepsTheDecisionButDropsItsResult() async throws {
    let held = Held()
    let api = TutorAPIStub()
    api.beforeDecision = { await held.wait() }
    let session = SessionStore.preview(account: .tutorTestAccount)
    let store = TutorStore(api: api, cache: AppCache(session: session))
    let decisions = TutorPlanDecisions()
    var finished = false
    decisions.decide(.applied, id: "change") { decision in
      let result = await store.decide(.fixture(id: "change"), goalId: "goal", decision: decision)
      guard case .obsolete = result else {
        XCTFail("A decision from the old visit reached the new one")
        return .done(())
      }
      finished = true
      return .obsolete
    }
    try await held.waitUntilHeld()
    decisions.leave()
    held.release()
    try await waitForTestCondition { finished }
    XCTAssertEqual(api.decidedGoalIds, ["goal"])
    XCTAssertNil(decisions["change"])
  }

  func testAppliedPlanChangeShowsInItsTurn() async {
    let turn = TutorTurn.fixture(id: "turn", planChange: .fixture(id: "change"))
    let api = TutorAPIStub(thread: TutorThreadPage(turns: [turn], hasMore: false, nextCursor: nil))
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    let result = await conversation.decide(.fixture(id: "change"), in: "turn", decision: .applied)

    guard case .done = result else {
      return XCTFail("Expected the decision to be saved, got \(result)")
    }
    XCTAssertEqual(conversation.turns.first?.planChange?.status, .applied)
  }

  func testExpiredSessionOnAPlanChangeSignsOutInsteadOfFailing() async {
    let session = SessionStore.preview(account: .tutorTestAccount)
    let turn = TutorTurn.fixture(id: "turn", planChange: .fixture(id: "change"))
    let api = TutorAPIStub(thread: TutorThreadPage(turns: [turn], hasMore: false, nextCursor: nil))
    api.decideFailure = APIError.unauthorized
    let conversation = TutorStore(api: api, cache: AppCache(session: session))
      .conversation(.plan(goalId: "goal", conversationId: "conversation"))
    await conversation.thread.load()

    let result = await conversation.decide(.fixture(id: "change"), in: "turn", decision: .applied)

    guard case .obsolete = result else {
      return XCTFail("Expected an obsolete result, got \(result)")
    }
    XCTAssertNil(session.authenticatedSession)
  }

  func testFailedPlanChangeKeepsTheProposal() async {
    let turn = TutorTurn.fixture(id: "turn", planChange: .fixture(id: "change"))
    let api = TutorAPIStub(thread: TutorThreadPage(turns: [turn], hasMore: false, nextCursor: nil))
    api.decideFailure = APIError.network
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    let result = await conversation.decide(.fixture(id: "change"), in: "turn", decision: .applied)

    guard case .failed(.network) = result else {
      return XCTFail("Expected a network failure, got \(result)")
    }
    XCTAssertEqual(conversation.turns.first?.planChange?.status, .proposed)
  }

  func testUndoneMemoryChangeStaysInItsTurnSayingSo() async {
    let change = TutorMemoryChange(
      action: .added, fact: .init(id: "fact", statement: "Likes maps"), previous: nil)
    let api = TutorAPIStub(answers: [[.text("Noted."), .memory([change]), .finish]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    conversation.draft = "I like maps"
    await conversation.send()

    async let first: Void = conversation.undoMemory(of: "question-1")
    async let second: Void = conversation.undoMemory(of: "question-1")
    _ = await (first, second)

    XCTAssertEqual(conversation.memoryChanges["question-1"], [change])
    XCTAssertEqual(conversation.memoryUndos["question-1"], .undone)
    XCTAssertEqual(api.undoneChanges, [[change]], "a second tap undoes nothing more")
  }

  func testOnlyADraftWithWordsCanBeSentWhileAQuestionCanBeAsked() async {
    let api = TutorAPIStub(answers: [[]])
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    conversation.draft = "  \n "
    XCTAssertFalse(conversation.canSendDraft)

    conversation.draft = "Why?"
    XCTAssertTrue(conversation.canSendDraft)

    api.beforeAnswer = {
      conversation.draft = "And then?"
      XCTAssertFalse(conversation.canSendDraft)
    }
    await conversation.send()
    api.beforeAnswer = nil
    XCTAssertTrue(conversation.canSendDraft)
  }

  func testLoadingEarlierMessagesPutsThemFirst() async {
    let latest = TutorTurn.fixture(id: "latest")
    let earlier = TutorTurn.fixture(id: "earlier")
    let api = TutorAPIStub(
      thread: TutorThreadPage(turns: [latest], hasMore: true, nextCursor: "cursor"),
      earlier: TutorThreadPage(turns: [earlier], hasMore: false, nextCursor: nil))
    let conversation = makeConversation(api: api)
    await conversation.thread.load()

    await conversation.loadEarlier()

    XCTAssertEqual(conversation.turns.map(\.id), ["earlier", "latest"])
    XCTAssertEqual(conversation.thread.value?.hasMore, false)
  }

  func testStoreKeepsOneConversationPerScope() {
    let store = TutorStore(
      api: TutorAPIStub(), cache: AppCache(session: .preview(account: .tutorTestAccount)))

    let unchecked = store.conversation(
      .item(itemId: "q", blockId: nil, answered: false))
    let checked = store.conversation(.item(itemId: "q", blockId: nil, answered: true))

    XCTAssertTrue(unchecked === checked)
    XCTAssertFalse(store.conversation(.chapter(chapterId: "c")) === checked)

    let first = store.conversation(.plan(goalId: "goal", conversationId: "a"))
    first.draft = "About a"

    XCTAssertEqual(store.conversation(.plan(goalId: "goal", conversationId: "b")).draft, "")
    XCTAssertTrue(store.conversation(.plan(goalId: "goal", conversationId: "a")) === first)

    let call = store.conversation(
      .call(callId: "call-1", topic: .call, goalId: "goal", suggestions: []))
    let sameCall = store.conversation(
      .call(
        callId: "call-1", topic: .call, goalId: "goal",
        suggestions: [TutorSuggestion(id: "next", label: "What should I practice next?")]))

    XCTAssertTrue(call === sameCall)
    XCTAssertFalse(
      store.conversation(.call(callId: "call-2", topic: .call, goalId: "goal", suggestions: []))
        === call)
  }

  /// The panel acts on the call's own goal, whichever goal is active.
  func testAPlanChangeAskedAboutACallIsDecidedOnTheCallsGoal() async {
    let turn = TutorTurn.fixture(id: "turn", planChange: .fixture(id: "change"))
    let api = TutorAPIStub(thread: TutorThreadPage(turns: [turn], hasMore: false, nextCursor: nil))
    let conversation = TutorStore(
      api: api, cache: AppCache(session: .preview(account: .tutorTestAccount))
    ).conversation(.call(callId: "call", topic: .task, goalId: "call-goal", suggestions: []))
    await conversation.thread.load()

    _ = await conversation.decide(.fixture(id: "change"), in: "turn", decision: .applied)

    XCTAssertEqual(api.decidedGoalIds, ["call-goal"])
  }

  /// Main's one-tap questions about a call: the first two that apply.
  func testACallOffersTheFirstTwoQuestionsThatApply() {
    func call(feedback: Bool = true, missed: Bool = false, better: Bool = false, word: String?)
      -> [String]
    {
      TutorSuggestion.call(hasFeedback: feedback, missedGoal: missed, betterWay: better, word: word)
        .map(\.id)
    }

    XCTAssertEqual(call(missed: true, better: true, word: "cuenta"), ["goals", "better"])
    XCTAssertEqual(call(word: "cuenta"), ["word", "next"])
    XCTAssertEqual(call(word: nil), ["next"])
    XCTAssertEqual(call(feedback: false, missed: true, word: nil), ["approach"])
    XCTAssertEqual(TutorSuggestion.speaking(graded: true).map(\.id), ["estimate", "first"])
    XCTAssertEqual(TutorSuggestion.speaking(graded: false).map(\.id), ["first"])
  }

  func testQuestionsAboutACheckedAnswerShowWhileItsInView() async {
    let thread = TutorThreadPage(
      turns: [
        .fixture(id: "screen", about: .step), .fixture(id: "answered", about: .answer),
        .fixture(id: "failed", status: .failed, about: .answer),
        .fixture(id: "asking", status: .running, about: .answer),
      ],
      hasMore: false, nextCursor: nil)
    let store = TutorStore(
      api: TutorAPIStub(thread: thread),
      cache: AppCache(session: .preview(account: .tutorTestAccount)))
    let screen = TutorScope.step(
      lessonId: "l", stepId: "s", stepNumber: 1, answer: nil, suggestions: [])
    let conversation = store.conversation(screen)
    await conversation.thread.load()

    XCTAssertEqual(conversation.turns.map(\.id), ["screen", "asking"])

    _ = store.conversation(
      .step(
        lessonId: "l", stepId: "s", stepNumber: 1, answer: .check(optionId: "a"), suggestions: []))

    XCTAssertEqual(conversation.turns.map(\.id), ["screen", "answered", "failed", "asking"])
  }

  func testChoosingAFormOnACheckFollowsUpcomingDrawingsWithoutChangingTheCheck() {
    let lesson = LessonLoad.ready(
      .init(
        id: "l", title: "Functions", language: "en", targetLanguage: nil, chapterTitle: nil,
        steps: [], summary: nil, tutorSuggestions: []))
    let decision = Components.Schemas.TeachingChangeDecision(
      change: .init(canApply: true, id: "choice", status: .applied, text: "Use tables."),
      figure: nil)
    guard case .ready(let applied) = lesson.applying(decision, to: "check") else {
      return XCTFail("Expected the lesson")
    }
    XCTAssertTrue(applied.appliedFigures.isEmpty)
    XCTAssertEqual(applied.pendingChangeId, "choice")
  }

  func testDrawingIsOnlyKeptAfterApplyAndUndoRevealsThePreviousDrawing() async throws {
    let cache = AppCache(session: .preview(account: .tutorTestAccount))
    let api = TutorAPIStub()
    var turn = TutorTurn.fixture(id: "question", about: .step)
    turn.step = .id("s")
    turn.teachingChange = .init(
      canApply: false, id: "change", status: .proposed, text: "Use tables.")
    turn.figure = .init(content: nil, form: .table, id: "figure", status: .drawing)
    api.thread.turns = [turn]
    let table = try JSONDecoder().decode(
      ActivityExploreContent.self,
      from: Data(
        #"{"template":"table","fields":{"headings":["x","y"],"rows":[["2","7"]]}}"#.utf8))
    let lesson: Resource<LessonLoad> = cache.resource(audience: .viewer) { _ in
      .ready(
        .init(
          id: "l", title: "Functions", language: "en", targetLanguage: nil, chapterTitle: nil,
          steps: [], summary: nil, tutorSuggestions: [],
          appliedFigures: [.init(changeId: "old", content: table, stepId: "s")]))
    }
    let conversation = TutorConversation(
      scope: .step(lessonId: "l", stepId: "s", stepNumber: 1, answer: nil, suggestions: []),
      api: api, cache: cache
    ) { answer, lessonId, stepId in
      XCTAssertEqual(lessonId, "l")
      XCTAssertEqual(stepId, "s")
      lesson.update { $0.applying(answer, to: stepId) }
    }
    await lesson.load()
    await conversation.thread.load()
    XCTAssertEqual(conversation.drawingIDs, ["question"])
    turn.figure = .init(content: .init(value1: table), form: .table, id: "figure", status: .ready)
    turn.teachingChange?.canApply = true
    api.refreshed = turn
    let session = try XCTUnwrap(cache.session.authenticatedSession)
    await conversation.refreshDrawing("question", session: session)
    XCTAssertTrue(conversation.drawingIDs.isEmpty)
    XCTAssertEqual(conversation.turns.first?.teachingChange?.canApply, true)

    func changes() -> [String] {
      guard case .ready(let lesson) = lesson.value else { return [] }
      return lesson.appliedFigures.map(\.changeId)
    }

    api.decideFailure = APIError.network
    let refused = await conversation.decideTeachingChange(
      "change", in: "question", status: .applied)
    XCTAssertFalse(refused)
    XCTAssertEqual(conversation.turns.first?.teachingChange?.status, .proposed)
    XCTAssertEqual(changes(), ["old"])

    api.decideFailure = nil
    let saved = await conversation.decideTeachingChange("change", in: "question", status: .applied)
    XCTAssertTrue(saved)
    XCTAssertEqual(conversation.turns.first?.teachingChange?.status, .applied)
    XCTAssertEqual(changes(), ["change", "old"])
    if case .ready(let applied) = lesson.value {
      XCTAssertEqual(applied.pendingChangeId, "change")
    }

    let undone = await conversation.decideTeachingChange("change", in: "question", status: .undone)
    XCTAssertTrue(undone)
    XCTAssertEqual(conversation.turns.first?.teachingChange?.status, .undone)
    XCTAssertEqual(changes(), ["old"])
  }

  func testChunksDecodeToAnswerEvents() throws {
    func event(_ json: String) throws -> TutorAnswerEvent? {
      try JSONDecoder().decode(TutorAnswerChunk.self, from: Data(json.utf8)).event()
    }

    XCTAssertEqual(try event(#"{"type":"text-delta","id":"answer","delta":"Hi"}"#), .text("Hi"))
    XCTAssertEqual(try event(#"{"type":"finish"}"#), .finish)
    XCTAssertEqual(
      try event(
        #"{"type":"data-figure","data":{"id":"f","status":"drawing","content":null,"form":"table"}}"#
      ), .figure(.init(content: nil, form: .table, id: "f", status: .drawing)))
    XCTAssertEqual(
      try event(
        #"{"type":"data-teaching-change","data":{"id":"c","status":"proposed","canApply":false,"text":"Use tables."}}"#
      ), .teachingChange(.init(canApply: false, id: "c", status: .proposed, text: "Use tables.")))
    XCTAssertEqual(
      try event(#"{"type":"data-saved-answer","data":{"answer":"Saved."}}"#), .savedAnswer("Saved.")
    )
    XCTAssertEqual(
      try event(#"{"type":"data-plan-changes-replaced","data":{"ids":["a"]}}"#),
      .planChangesReplaced(["a"]))
    XCTAssertEqual(
      try event(
        #"{"type":"data-memory","data":[{"action":"added","fact":{"id":"f","statement":"Likes maps"},"previous":null}]}"#
      ),
      .memory([
        TutorMemoryChange(
          action: .added, fact: .init(id: "f", statement: "Likes maps"), previous: nil)
      ]))
    XCTAssertNil(try event(#"{"type":"text-start","id":"answer"}"#))
    XCTAssertNil(try event(#"{"type":"data-memory","data":{"unexpected":true}}"#))
    XCTAssertThrowsError(try event(#"{"type":"error","errorText":"boom"}"#))
  }

  func testAMemoryUndoThatDidNotGoThroughCanBeTriedAgain() async {
    let api = TutorAPIStub(answers: [[.memory([.likesMaps]), .text("Noted."), .finish]])
    api.undoResults = [.failure(APIError.network), .success(true)]
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    conversation.draft = "I like maps"
    await conversation.send()
    let turnID = conversation.turns[0].id

    await conversation.undoMemory(of: turnID)

    XCTAssertEqual(conversation.memoryUndos[turnID], .failed)

    await conversation.undoMemory(of: turnID)

    XCTAssertEqual(conversation.memoryUndos[turnID], .undone)
    XCTAssertEqual(api.undoCount, 2)
  }

  func testAMemoryUndoThatChangedSinceIsNotSentAgain() async {
    let api = TutorAPIStub(answers: [[.memory([.likesMaps]), .text("Noted."), .finish]])
    api.undoResults = [.success(false)]
    let conversation = makeConversation(api: api)
    await conversation.thread.load()
    conversation.draft = "I like maps"
    await conversation.send()
    let turnID = conversation.turns[0].id

    await conversation.undoMemory(of: turnID)
    await conversation.undoMemory(of: turnID)

    XCTAssertEqual(conversation.memoryUndos[turnID], .changedSince)
    XCTAssertEqual(api.undoCount, 1)
  }

  private func makeConversation(api: TutorAPIStub) -> TutorConversation {
    TutorStore(api: api, cache: AppCache(session: .preview(account: .tutorTestAccount)))
      .conversation(.plan(goalId: "goal", conversationId: "conversation"))
  }
}

/// A lesson's Ask in a sheet keeps its view as the lesson moves to its next step, so an
/// offer still waiting for its step's thread is dropped, never sent for the step the learner left.
@MainActor
final class TutorOfferStepTests: XCTestCase {
  func testAnOfferWaitingWhenTheLearnerMovesOnIsNeverSent() async throws {
    let api = TutorAPIStub()
    let held = Held()
    api.beforeThread = { await held.wait() }
    let session = SessionStore.preview(account: .tutorTestAccount)
    let tutor = TutorStore(api: api, cache: AppCache(session: session))
    let simpler = TutorSuggestion(
      id: "simpler", label: "Explain it more simply", lessonSuggestionID: "simpler")
    let step = Step(
      scope: .plan(goalId: "step-a", conversationId: "conversation"),
      draft: TutorDraft(suggestion: simpler, offer: UUID(), sendsAtOnce: true))
    let clients = APIClientFactory.live(baseURL: AppConfiguration.current.apiBaseURL)

    let oldThread = tutor.conversation(step.scope).thread
    try show(
      StepThread(step: step)
        .environment(tutor)
        .environment(session)
        .environment(
          LearnerSummaryStore(
            api: LearnerSummaryAPI(clients: clients), cache: AppCache(session: session))
        )
        .zoonkStyles())
    try await held.waitUntilHeld()

    step.scope = .plan(goalId: "step-b", conversationId: "conversation")
    step.draft = nil
    try await waitForTestCondition("The next step did not render") {
      step.renderedScope == step.scope
    }
    held.release()
    try await waitForTestCondition("The old thread result was not consumed") {
      oldThread.freshValue != nil && !oldThread.isRefreshing
    }

    XCTAssertTrue(api.requestIDs.isEmpty, "Nothing is asked for the step the learner left")
  }
}

@MainActor
@Observable
private final class Step {
  var renderedScope: TutorScope?
  var scope: TutorScope
  var draft: TutorDraft?

  init(scope: TutorScope, draft: TutorDraft?) {
    self.scope = scope
    self.draft = draft
  }
}

private struct StepThread: View {
  let step: Step

  var body: some View {
    TutorThreadView(scope: step.scope, draft: step.draft) { EmptyView() }
      .onChange(of: step.scope, initial: true) { step.renderedScope = step.scope }
  }
}

/// A read the test lets through when it says, every read after it at once.
@MainActor
private final class Held {
  private var holding: TestContinuation<Void>?
  private var released = false

  func wait(file: StaticString = #filePath, line: UInt = #line) async {
    guard !released, holding == nil else {
      return
    }

    await withTestVoidContinuation(file: file, line: line) { continuation in
      holding = continuation
    }
  }

  func waitUntilHeld(file: StaticString = #filePath, line: UInt = #line) async throws {
    try await waitForTestCondition("The fixture request never arrived", file: file, line: line) {
      self.isHeld
    }
  }

  private var isHeld: Bool { holding != nil }

  func release() {
    released = true
    holding?.resume()
    holding = nil
  }
}

@MainActor
private final class TypedDuringReread {
  var send: Task<Void, Never>?
  var held: TestContinuation<Void>?
}

private final class TutorAPIStub: TutorAPIClient, @unchecked Sendable {
  var thread: TutorThreadPage
  var earlier: TutorThreadPage
  var askFailures: [Error]
  var answers: [[TutorAnswerEvent]]
  var answerFailure: TutorFailure?
  var decideFailure: Error?
  var questionFailure: Error?
  var questionStatus = TutorTurn.Status.completed
  var beforeDecision: (@MainActor () async -> Void)?
  var beforeAsk: (@MainActor () async -> Void)?
  var beforeThread: (@MainActor () async -> Void)?
  var beforeQuestion: (@MainActor () async -> Void)?
  var beforeAnswer: (@MainActor () async -> Void)?
  var undoResults: [Result<Bool, Error>] = []
  private(set) var undoCount = 0
  private(set) var requestIDs: [String] = []
  private(set) var askedScopes: [TutorScope] = []
  private(set) var decidedGoalIds: [String] = []
  private(set) var threadReads = 0
  private(set) var suggestions: [String?] = []
  private(set) var undoneChanges: [[TutorMemoryChange]] = []
  private var asked = 0

  init(
    thread: TutorThreadPage = .empty, earlier: TutorThreadPage = .empty, askFailures: [Error] = [],
    answers: [[TutorAnswerEvent]] = [], answerFailure: TutorFailure? = nil
  ) {
    self.thread = thread
    self.earlier = earlier
    self.askFailures = askFailures
    self.answers = answers
    self.answerFailure = answerFailure
  }

  func thread(_ scope: TutorScope, cursor: String?, token: String) async throws -> TutorThreadPage {
    threadReads += 1
    await beforeThread?()
    return cursor == nil ? thread : earlier
  }

  func ask(
    _ scope: TutorScope, question: String, suggestion: String?, requestId: String, token: String
  ) async throws -> TutorAskedQuestion {
    requestIDs.append(requestId)
    askedScopes.append(scope)
    suggestions.append(suggestion)
    await beforeAsk?()

    if !askFailures.isEmpty {
      throw askFailures.removeFirst()
    }

    asked += 1
    return TutorAskedQuestion(
      turn: .fixture(id: "question-\(asked)", question: question, status: .pending),
      missionMoment: nil)
  }

  func answer(questionId: String, token: String) -> AsyncThrowingStream<TutorAnswerEvent, Error> {
    let events = answers.isEmpty ? [] : answers.removeFirst()
    let failure = answerFailure
    let beforeAnswer = beforeAnswer

    return AsyncThrowingStream { continuation in
      Task { @MainActor in
        await beforeAnswer?()

        for event in events {
          continuation.yield(event)
        }

        continuation.finish(throwing: failure)
      }
    }
  }

  func question(id: String, token: String) async throws -> TutorTurn {
    await beforeQuestion?()

    if let questionFailure {
      throw questionFailure
    }

    return refreshed ?? .fixture(id: id, status: questionStatus)
  }

  var refreshed: TutorTurn?

  func decideTeachingChange(id: String, status: TeachingDecision, token: String) async throws
    -> Components.Schemas.TeachingChangeDecision
  {
    if let decideFailure { throw decideFailure }
    guard let figure = refreshed?.figure else { throw APIError.unavailable }
    return .init(
      change: .init(
        canApply: status == .undone, id: id, status: status == .applied ? .applied : .undone,
        text: "Use tables."), figure: .init(value1: figure))
  }

  func decidePlanChange(
    goalId: String, changeId: String, decision: PlanChangeDecision, quote: PlanChangeQuote?,
    token: String
  ) async throws -> Components.Schemas.PathPlanChange {
    await beforeDecision?()
    try Task.checkCancellation()
    decidedGoalIds.append(goalId)

    if let decideFailure {
      throw decideFailure
    }

    return .init(
      canApply: false, canUndo: true, createdAt: .now, effect: nil, id: changeId, kind: "edited",
      lessonsKnown: 0, officialDate: nil, operations: [], quote: .init(value1: "quote"),
      reason: "Easier lessons", source: "tutor", status: .applied)
  }

  func undoMemoryChanges(_ changes: [TutorMemoryChange], token: String) async throws -> Bool {
    undoCount += 1
    undoneChanges.append(changes)
    return try undoResults.isEmpty ? true : undoResults.removeFirst().get()
  }
}

extension TutorMemoryChange {
  fileprivate static let likesMaps = TutorMemoryChange(
    action: .added, fact: .init(id: "fact", statement: "Likes maps"), previous: nil)
}

extension TutorTurn {
  fileprivate static func fixture(
    id: String, question: String = "Question", status: Status = .completed, about: About = .plan,
    planChange: Components.Schemas.PlanChange? = nil
  ) -> TutorTurn {
    TutorTurn(
      id: id, question: question, answer: status == .completed ? "Answer" : nil, status: status,
      createdAt: .now, about: about, step: nil, planChange: planChange, toolOffer: nil)
  }
}

extension Components.Schemas.PlanChange {
  fileprivate static func fixture(id: String) -> Self {
    .init(
      canApply: true, canUndo: false, createdAt: .now, effect: nil, id: id, kind: "edited",
      lessonsKnown: 0, officialDate: nil, operations: [], quote: .init(value1: "quote"),
      reason: "Easier lessons", source: "tutor", status: .proposed, examDocument: .notice)
  }
}

extension CurrentAccount {
  fileprivate static let tutorTestAccount = CurrentAccount(
    account: AccountAccess(
      deletion: AccountDeletionRequirements(hasAppleAccount: false),
      subscription: nil),
    user: AccountUser(
      email: "learner@zoonk.test",
      id: "tutor-test-user",
      image: nil,
      name: "Learner",
      username: "learner"))
}
