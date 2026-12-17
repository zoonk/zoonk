import XCTest

@testable import Zoonk

/// Setup moves on while its answers save in the background, in order, one at a time.
@MainActor
final class GoalSetupFlowTests: XCTestCase {
  private typealias Step = Components.Schemas.PathOnboardingStep

  private let level: [String: Any] = ["level": "basic", "question": "level"]
  private let skip: [String: Any] = ["forever": false, "question": "skipProfile"]

  private func flow(
    _ steps: [Step], server: HeldAnswers, deadline: Duration = .seconds(15)
  ) -> GoalSetupFlow {
    // Answers a test leaves out drop when it ends, so their waits can't fail a later test.
    addTeardownBlock { server.dropHeld() }
    return GoalSetupFlow(answers: SetupAnswers(goalID: "goal", steps: steps), deadline: deadline) {
      try await server.send($0, goalID: $1)
    }
  }

  func testFinishLaterKeepsTheFirstFollowUpUntilItsOwnSave() {
    let id = UUID().uuidString
    let draft = FollowUpDraft(goalID: id)
    defer { draft.clear() }
    let questions = ["Which instrument?", "Which music?"]
    let saved = ["Flute", "Jazz"]
    draft.keep(question: questions[0], previous: saved[0], answer: "")
    let reopened = FollowUpDraft(goalID: id)
    XCTAssertEqual(reopened.opening(questions: questions, answers: saved), ["", "Jazz"])

    reopened.keep(question: questions[0], previous: saved[0], answer: "Oboe")
    draft.saved("")
    XCTAssertEqual(reopened.opening(questions: questions, answers: saved), ["Oboe", "Jazz"])
    reopened.saved("Oboe")
    XCTAssertEqual(draft.opening(questions: questions, answers: saved), saved)
  }

  func testBackVisitsEachFollowUpWithoutQueuingAnotherAnswer() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.followUps, .studies]
    let flow = flow(steps, server: server)
    func progress() -> SetupProgress? {
      SetupProgress(
        current: flow.answers.current, history: flow.answers.history,
        steps: flow.answers.stepsAhead(steps), followUpCount: 2, followUpIndex: flow.followUpIndex)
    }
    XCTAssertEqual(progress(), SetupProgress(step: 1, total: 3))
    let now = ContinuousClock.now
    flow.touched(at: now)
    flow.pressedBar()
    flow.nextFollowUp(at: now)
    XCTAssertEqual(progress(), SetupProgress(step: 2, total: 3))
    flow.touched(at: now + .milliseconds(50))
    XCTAssertTrue(flow.ignoresBarPress(at: now + .milliseconds(50)))
    XCTAssertTrue(flow.answers.queue.answers.isEmpty)

    flow.answer(
      ["question": "followUps", "answers": [NSNull(), "Jazz"] as [Any]],
      for: .followUps, steps: steps, waits: false)
    try await waitForTestCondition("The follow-ups never went out") { server.isHolding }
    XCTAssertEqual(progress(), SetupProgress(step: 3, total: 3))
    flow.back(followUpCount: 2) { _ in true }
    XCTAssertEqual(progress(), SetupProgress(step: 2, total: 3))
    flow.back(followUpCount: 2) { _ in true }
    XCTAssertEqual(flow.answers.current, .followUps)
    XCTAssertEqual(progress(), SetupProgress(step: 1, total: 3))
    XCTAssertEqual(server.sentQuestions, ["followUps"])
  }

  func testTheNextQuestionShowsWhileTheAnswerIsStillOut() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)

    XCTAssertEqual(flow.answers.current, .studies)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    XCTAssertEqual(flow.answers.current, .studies)
  }

  func testAnswersGoOutOneAtATimeOldestFirst() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    flow.answer(skip, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The first answer never went out") { server.isHolding }

    XCTAssertEqual(server.sentQuestions, ["level"])

    server.reply([.studies, .watch])
    try await waitForTestCondition("The second answer never went out") {
      server.sentQuestions == ["level", "skipProfile"]
    }
  }

  func testFinishLaterWaitsForTheLastQueuedAnswerToSave() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)
    var didClose = false

    flow.answer(level, for: .level, steps: steps, waits: false)
    flow.answer(skip, for: .studies, steps: steps, waits: false)
    try await waitForTestCondition("The first answer never went out") { server.isHolding }

    flow.leave(from: .finishLater) { didClose = true }
    XCTAssertEqual(flow.leavingFrom, .finishLater)
    XCTAssertFalse(didClose)

    server.reply([.studies, .watch])
    try await waitForTestCondition("The second answer never went out") {
      server.sentQuestions == ["level", "skipProfile"]
    }
    XCTAssertEqual(flow.leavingFrom, .finishLater)
    XCTAssertFalse(didClose)

    server.reply([.plan])
    try await waitForTestCondition("Setup never closed after saving both answers") { didClose }
    XCTAssertNil(flow.leavingFrom)
  }

  func testAFailedSaveKeepsSetupOpenAndTryAgainSendsItAgain() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)
    var didClose = false

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    flow.leave(from: .close) { didClose = true }
    XCTAssertEqual(flow.leavingFrom, .close)
    server.fail(OnboardingError.failed(.network))
    try await waitForTestCondition("The failure never showed") { flow.answers.queue.failed }

    XCTAssertEqual(flow.answers.current, .studies)
    XCTAssertFalse(server.isHolding)
    XCTAssertFalse(didClose)
    XCTAssertNil(flow.leavingFrom)

    flow.retry()
    try await waitForTestCondition("Try again sent nothing") { server.isHolding }
    XCTAssertEqual(server.sentQuestions, ["level", "level"])
    server.reply([.studies, .watch])
    try await waitForTestCondition("The retry never saved") { flow.answers.queue.answers.isEmpty }
    XCTAssertFalse(didClose)
  }

  func testAnAnswerPastItsDeadlineFailsWithoutWaitingForItsReply() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies]
    let flow = flow(steps, server: server, deadline: .milliseconds(50))

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The deadline never passed") { flow.answers.queue.failed }

    XCTAssertEqual(flow.answers.current, .studies)
    server.reply([.studies])
  }

  func testARefusedAnswerBringsItsQuestionBackAndHoldsTheAnswersAfterIt() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    flow.answer(skip, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    server.fail(OnboardingError.refused)
    try await waitForTestCondition("The question never came back") {
      flow.answers.current == .level
    }

    XCTAssertEqual(flow.answers.refusedHere?.refusal, .refused)
    try await Task.sleep(for: .milliseconds(100))
    XCTAssertEqual(server.sentQuestions, ["level"])

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The answer again never went out") {
      server.sentQuestions == ["level", "level"]
    }
  }

  func testARefusedAnswerBringsItsQuestionBack() async throws {
    let server = HeldAnswers()
    let flow = flow([.targetDate], server: server)
    let date: [String: Any] = ["question": "targetDate", "targetDate": NSNull()]

    flow.answer(date, for: flow.answers.current, steps: [.targetDate], waits: false)

    XCTAssertEqual(flow.answers.current, .plan)
    XCTAssertTrue(flow.answers.waitsForAnswers)

    try await waitForTestCondition("The answer never went out") { server.isHolding }
    server.fail(OnboardingError.refused)
    try await waitForTestCondition("The date question never came back") {
      flow.answers.current == .targetDate
    }

    XCTAssertEqual(flow.answers.refusedHere?.refusal, .refused)
  }

  func testAGateWaitsForTheAnswersBeforeItThenGoesWhereTheLatestStepsSay() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .placement, .targetDate]
    let flow = flow(steps, server: server)

    flow.answer(
      ["level": "none", "question": "level"], for: flow.answers.current, steps: steps, waits: false)

    XCTAssertEqual(flow.answers.current, .placement)
    XCTAssertTrue(flow.answers.waitsForAnswers)

    try await waitForTestCondition("The answer never went out") { server.isHolding }
    server.reply([.targetDate])
    try await waitForTestCondition("The gate never moved on") {
      flow.answers.current == .targetDate
    }
  }

  func testAnAnswerThatDecidesWhatFollowsWaitsForItsReplyAndHoldsBack() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.reason, .level, .targetDate]
    let flow = flow(steps, server: server)

    flow.answer(
      ["question": "reason", "reason": "certificate"], for: flow.answers.current, steps: steps,
      waits: true)
    try await waitForTestCondition("The answer never went out") { server.isHolding }

    XCTAssertEqual(flow.answers.current, .reason)
    XCTAssertTrue(flow.answers.isWaiting)

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    flow.back(followUpCount: 0) { _ in true }

    XCTAssertEqual(flow.answers.current, .reason)
    XCTAssertEqual(server.sentQuestions, ["reason"])

    server.reply([.target, .level, .targetDate], goalID: "exam")
    try await waitForTestCondition("The answer never moved on") { flow.answers.goalID == "exam" }
    XCTAssertEqual(flow.answers.current, .target)
  }

  func testAWaitingAnswerWhoseSaveFailedIsReplacedByTheCorrection() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.reason, .level, .targetDate]
    let flow = flow(steps, server: server)

    flow.answer(
      ["question": "reason", "reason": "certificate", "words": "DELE"], for: .reason,
      steps: steps, waits: true)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    server.fail(OnboardingError.failed(.network))
    try await waitForTestCondition("The failure never showed") { flow.answers.queue.failed }

    XCTAssertFalse(flow.answers.isWaiting)

    flow.answer(
      ["question": "reason", "reason": "travel"], for: .reason, steps: steps, waits: true)
    try await waitForTestCondition("The correction never went out") {
      server.sentQuestions == ["reason", "reason"]
    }

    XCTAssertTrue(flow.answers.isWaiting)
    server.reply([.level, .targetDate])
    try await waitForTestCondition("The correction never moved on") {
      flow.answers.current == .level
    }
  }

  func testLeavingAfterAFailedSaveGoesNowAndDropsWhatDidNotSave() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)
    var didClose = false

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    server.fail(OnboardingError.failed(.network))
    try await waitForTestCondition("The failure never showed") { flow.answers.queue.failed }

    flow.leave(from: .close) { didClose = true }

    XCTAssertTrue(didClose)
    XCTAssertTrue(flow.answers.queue.answers.isEmpty)
    XCTAssertEqual(server.sentQuestions, ["level"])
  }

  func testAnAnswerAfterStartOverGoesOutOnceTheReplyFromBeforeEnds() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    flow.abandon()
    flow.answer(skip, for: flow.answers.current, steps: steps, waits: false)
    server.reply([.studies, .watch])

    try await waitForTestCondition("The answer after Start over never went out") {
      server.sentQuestions == ["level", "skipProfile"]
    }
    server.reply([.plan])
  }

  func testBackOpensTheEarlierScreenAtOnceWhileItsAnswerIsOut() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)

    flow.answer(level, for: flow.answers.current, steps: steps, waits: false)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    flow.back(followUpCount: 0) { _ in true }

    XCTAssertEqual(flow.answers.current, .level)

    flow.answer(
      ["level": "advanced", "question": "level"], for: flow.answers.current, steps: steps,
      waits: false)

    XCTAssertEqual(flow.answers.current, .studies)

    server.reply(steps)
    try await waitForTestCondition("The new answer never went out after the one out") {
      server.sentQuestions == ["level", "level"]
    }
  }

  func testOnceSetupClosesTheAnswerOutFinishesAndTheRestStayUnsent() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    var flow: GoalSetupFlow? = flow(steps, server: server)

    flow?.answer(level, for: flow?.answers.current ?? .plan, steps: steps, waits: false)
    flow?.answer(skip, for: flow?.answers.current ?? .plan, steps: steps, waits: false)
    try await waitForTestCondition("The answer never went out") { server.isHolding }
    flow = nil
    server.reply(steps)
    try await Task.sleep(for: .milliseconds(100))

    XCTAssertNil(flow)
    XCTAssertEqual(server.sentQuestions, ["level"])
  }

  func testAPressFromAScreenAlreadyReplacedAnswersNothing() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.addressForm, .work, .studies]
    let flow = flow(steps, server: server)
    let skipAddress: [String: Any] = ["answer": ["declined": true], "question": "addressForm"]

    flow.answer(skipAddress, for: .addressForm, steps: steps, waits: false)
    flow.answer(skipAddress, for: .addressForm, steps: steps, waits: false)

    XCTAssertEqual(flow.answers.current, .work)
    XCTAssertEqual(flow.answers.queue.answers.map(\.step), [.addressForm])
  }

  func testATouchAsAWaitingAnswerSavesCannotSkipTheNextQuestion() async throws {
    let server = HeldAnswers()
    let steps: [Step] = [.purpose, .level]
    let flow = flow(steps, server: server)
    flow.touched()
    flow.pressedBar()
    flow.answer(
      ["question": "purpose", "purpose": "work"], for: .purpose, steps: steps, waits: true)
    try await waitForTestCondition("The answer never went out") { server.isHolding }

    server.reply([.level])
    try await waitForTestCondition("The next question never opened") {
      flow.answers.current == .level
    }
    let shown = try XCTUnwrap(flow.shownByTouchAt)
    flow.touched(at: shown)
    XCTAssertTrue(flow.ignoresBarPress(at: shown))
    XCTAssertFalse(flow.ignoresBarPress(at: shown), "A key pressed after an ignored tap counts")
    flow.touched(at: shown, receivedAt: shown + .seconds(3))
    XCTAssertTrue(flow.ignoresBarPress(at: shown + .seconds(3)), "A busy phone got the tap late")
    flow.touched(at: shown + .seconds(1))
    XCTAssertFalse(flow.ignoresBarPress(at: shown + .seconds(1)))
  }

  func testOnlyATouchRightAfterATouchMovedTheScreenOnIsIgnored() {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)
    let touched = ContinuousClock.now

    flow.touched(at: touched)
    flow.pressedBar()
    flow.answer(
      level, for: flow.answers.current, steps: steps, waits: false, at: touched + .milliseconds(80))
    let shown = flow.shownByTouchAt

    XCTAssertEqual(shown, touched + .milliseconds(80))
    XCTAssertFalse(
      flow.ignoresBarPress(at: touched + .milliseconds(300)),
      "A keyboard or VoiceOver press always counts")
    flow.touched(at: touched + .milliseconds(300))
    XCTAssertTrue(flow.ignoresBarPress(at: touched + .milliseconds(300)))
    flow.touched(at: touched + .milliseconds(600))
    XCTAssertFalse(flow.ignoresBarPress(at: touched + .milliseconds(600)))

    flow.answer(
      skip, for: flow.answers.current, steps: steps, waits: false, at: touched + .seconds(5))

    XCTAssertNil(flow.shownByTouchAt, "A screen left by the keyboard guards nothing")
  }

  func testATapAfterBackOrAKeyboardsReturnIsNeverTakenForASecondTouch() {
    let server = HeldAnswers()
    let steps: [Step] = [.level, .studies, .watch]
    let flow = flow(steps, server: server)
    let tapped = ContinuousClock.now

    flow.touched(at: tapped)
    flow.pressedBar()
    flow.answer(level, for: .level, steps: steps, waits: false, at: tapped)
    XCTAssertEqual(flow.answers.current, .studies)

    flow.touched(at: tapped + .milliseconds(100))
    flow.back(followUpCount: 0) { _ in true }
    XCTAssertEqual(flow.answers.current, .level)
    flow.touched(at: tapped + .milliseconds(250))
    XCTAssertFalse(
      flow.ignoresBarPress(at: tapped + .milliseconds(250)), "Continue right after Back counts")

    // A Return on the keyboard moved it on, the last touch having been on the field.
    flow.touched(at: tapped + .seconds(1))
    flow.answer(level, for: .level, steps: steps, waits: false, at: tapped + .seconds(2))
    XCTAssertEqual(flow.answers.current, .studies)
    flow.touched(at: tapped + .seconds(2) + .milliseconds(100))
    XCTAssertFalse(flow.ignoresBarPress(at: tapped + .seconds(2) + .milliseconds(100)))
  }
}

@MainActor
private final class HeldAnswers {
  private(set) var sentQuestions: [String] = []
  private var held: [TestContinuation<SetupReply>] = []
  private var isClosed = false

  var isHolding: Bool { !held.isEmpty }

  func send(_ answer: OnboardingAnswer, goalID: String) async throws -> SetupReply {
    let json = try JSONSerialization.jsonObject(with: JSONEncoder().encode(answer))
    sentQuestions.append((json as? [String: Any])?["question"] as? String ?? "")
    if isClosed { throw CancellationError() }
    return try await withTestContinuation { held.append($0) }
  }

  func reply(_ steps: [Components.Schemas.PathOnboardingStep], goalID: String = "goal") {
    held.removeFirst().resume(returning: SetupReply(goalID: goalID, steps: steps))
  }

  func fail(_ error: Error) {
    held.removeFirst().resume(throwing: error)
  }

  /// Ends the test's server: what it still holds fails, and what comes after fails at once.
  func dropHeld() {
    isClosed = true
    while !held.isEmpty { fail(CancellationError()) }
  }
}
