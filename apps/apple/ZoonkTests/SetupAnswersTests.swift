import XCTest

@testable import Zoonk

/// Main's `answered-step.test.ts` case table, so setup's answers move on alike on every platform.
final class SetupAnswersTests: XCTestCase {
  private typealias Step = Components.Schemas.PathOnboardingStep

  private func start(_ steps: [Step]) -> SetupAnswers {
    SetupAnswers(goalID: "goal", steps: steps)
  }

  private func input(_ json: [String: Any]) throws -> OnboardingAnswer {
    try JSONDecoder().decode(
      OnboardingAnswer.self, from: JSONSerialization.data(withJSONObject: json))
  }

  private var level: OnboardingAnswer {
    get throws { try input(["level": "basic", "question": "level"]) }
  }

  private var skip: OnboardingAnswer {
    get throws { try input(["forever": false, "question": "skipProfile"]) }
  }

  private func answered(
    _ state: SetupAnswers, _ answer: OnboardingAnswer, steps: [Step], waits: Bool = false
  ) -> SetupAnswers {
    var state = state
    state.answer(answer, for: state.current, waits: waits, steps: steps)
    return state
  }

  /// Sends the oldest answer and saves it with the steps the server would list after it.
  private func savingNext(
    _ state: SetupAnswers, steps: [Step], goalID: String = "goal",
    file: StaticString = #filePath, line: UInt = #line
  ) throws -> SetupAnswers {
    var state = state
    let next = try XCTUnwrap(state.answerToSend, "Nothing to send", file: file, line: line)
    state.markSending(next.id)
    state.save(next.id, goalID: goalID, steps: steps)
    return state
  }

  private func sendingNext(_ state: SetupAnswers) throws -> (SetupAnswers, Int) {
    var state = state
    let next = try XCTUnwrap(state.answerToSend)
    state.markSending(next.id)
    return (state, next.id)
  }

  func testShowsTheNextQuestionAtOnceAndKeepsTheAnswerOnItsWay() throws {
    let steps: [Step] = [.level, .studies, .watch, .followUps]
    let state = answered(start(steps), try level, steps: steps)

    XCTAssertEqual(state.current, .studies)
    XCTAssertEqual(state.history, [.level])
    XCTAssertEqual(state.queue.answers.map(\.step), [.level])
    XCTAssertEqual(state.stepsAhead(steps), [.studies, .watch, .followUps])
  }

  func testSendsOneAnswerAtATimeInTheOrderTheyWereGiven() throws {
    let steps: [Step] = [.level, .studies, .watch]
    var state = answered(start(steps), try level, steps: steps)
    state.answer(try skip, for: .studies, skipsProfile: true, steps: steps)
    let first = try XCTUnwrap(state.answerToSend)

    XCTAssertEqual(first.step, .level)

    state.markSending(first.id)

    XCTAssertNil(state.answerToSend)
  }

  func testAnswersAScreenOnceWhenItsPressedTwice() throws {
    let steps: [Step] = [.level, .studies]
    let once = answered(start(steps), try level, steps: steps)
    var again = once
    again.answer(try level, for: .level, steps: steps)

    XCTAssertEqual(again, once)
  }

  func testNeverMovesTheScreenTheLearnerIsOnWhenAnEarlierAnswerIsSaved() throws {
    let steps: [Step] = [.level, .studies, .watch, .listen]
    var onWatch = answered(start(steps), try level, steps: steps)
    onWatch.answer(try skip, for: .studies, skipsProfile: false, steps: steps)
    let saved = try savingNext(onWatch, steps: [.studies, .watch, .listen])

    XCTAssertEqual(saved.current, onWatch.current)
  }

  func testSkipsEveryQuestionAboutTheLearnerWithSkipAll() throws {
    let steps: [Step] = [.studies, .watch, .listen, .buddy, .followUps]
    var state = start(steps)
    state.answer(try skip, for: .studies, skipsProfile: true, steps: steps)

    XCTAssertEqual(state.current, .buddy)
  }

  func testAsksTheRoleAWorkPurposeAddsAtTheFirstMoveAfterItsReplyListsIt() throws {
    let steps: [Step] = [.purpose, .level, .targetDate, .followUps]
    let onLevel = answered(
      start(steps), try input(["purpose": "work", "question": "purpose"]), steps: steps)
    let replied: [Step] = [.level, .role, .targetDate, .followUps]
    let saved = try savingNext(onLevel, steps: replied)

    XCTAssertEqual(answered(saved, try level, steps: replied).current, .role)
  }

  func testARequiredChoiceFoundDuringTheWaitComesBeforeTheLesson() {
    var answers = start([.plan])
    answers.askRequired([.examChoice])

    XCTAssertEqual(answers.current, .examChoice)
    XCTAssertTrue(answers.history.isEmpty)
    answers.askRequired([.contentCountry])
    XCTAssertEqual(answers.current, .examChoice)
  }

  func testKeepsAGateWaitingWhileAnswersBeforeItAreOnTheirWayThenOpensWhereTheStepsSay() throws {
    let steps: [Step] = [.level, .placement, .followUps]
    let onPlacement = answered(
      start(steps), try input(["level": "none", "question": "level"]), steps: steps)

    XCTAssertEqual(onPlacement.current, .placement)
    XCTAssertTrue(onPlacement.waitsForAnswers)

    let saved = try savingNext(onPlacement, steps: [.followUps])

    XCTAssertEqual(saved.current, .followUps)
    XCTAssertFalse(saved.waitsForAnswers)
  }

  func testKeepsAnAnswerThatDecidesWhatFollowsOnItsScreenUntilItsSaved() throws {
    let steps: [Step] = [.reason, .level, .followUps]
    let reason = try input(["question": "reason", "reason": "certificate"])
    let waiting = answered(start(steps), reason, steps: steps, waits: true)

    XCTAssertEqual(waiting.current, .reason)
    XCTAssertTrue(waiting.isWaiting)
    XCTAssertEqual(answered(waiting, try level, steps: steps), waiting)

    let saved = try savingNext(waiting, steps: [.level, .followUps])

    XCTAssertEqual(saved.current, .level)
    XCTAssertEqual(saved.history, [.reason])
    XCTAssertFalse(saved.isWaiting)
  }

  func testGoesOnAtTheOtherGoalWhenTheAnswerMovedTheGoal() throws {
    let steps: [Step] = [.reason, .level, .followUps]
    let reason = try input(["question": "reason", "reason": "certificate"])
    let waiting = answered(start(steps), reason, steps: steps, waits: true)
    let moved = try savingNext(waiting, steps: [.target, .level, .followUps], goalID: "exam")

    XCTAssertEqual(moved.current, .target)
    XCTAssertEqual(moved.history, [])
    XCTAssertEqual(moved.goalID, "exam")
  }

  func testLetsTheLearnerGoBackFromAFailedWaitingAnswerAndAnswerThere() throws {
    let steps: [Step] = [.level, .examChoice, .followUps]
    let choice = try input(["choices": NSNull(), "question": "examChoice"])
    let onChoice = answered(start(steps), try level, steps: steps)
    var (failed, _) = try sendingNext(answered(onChoice, choice, steps: steps, waits: true))
    failed.fail()

    failed.back()
    let advanced = try input(["level": "advanced", "question": "level"])
    let corrected = answered(failed, advanced, steps: steps)

    XCTAssertEqual(failed.current, .level)
    XCTAssertFalse(failed.isWaiting)
    XCTAssertEqual(corrected.current, .followUps)
    XCTAssertEqual(corrected.queue.answers.map(\.step), [.examChoice, .level])
  }

  func testKeepsTheLearnerWhereTheyAreAndSendsNothingUntilTheyTryAgain() throws {
    let steps: [Step] = [.level, .studies, .watch]
    var (failed, _) = try sendingNext(answered(start(steps), try level, steps: steps))
    failed.fail()

    XCTAssertEqual(failed.current, .studies)
    XCTAssertNil(failed.answerToSend)

    failed.retry()

    XCTAssertEqual(failed.answerToSend?.step, .level)
  }

  func testCountsTheSavesThatFailInARowSoARetryThatFailsAgainReadsDifferently() throws {
    let steps: [Step] = [.level, .studies, .watch]
    var (state, id) = try sendingNext(answered(start(steps), try level, steps: steps))
    state.fail()
    state.retry()
    state.markSending(id)
    state.fail()

    XCTAssertEqual(state.queue.failures, 2)

    state.retry()
    let saved = try savingNext(state, steps: [.studies, .watch])

    XCTAssertEqual(saved.queue.failures, 0)
  }

  func testSendsAgainWhenTheLearnerAnswersTheNextQuestion() throws {
    let steps: [Step] = [.level, .studies, .watch]
    var (failed, _) = try sendingNext(answered(start(steps), try level, steps: steps))
    failed.fail()
    failed.answer(try skip, for: .studies, skipsProfile: true, steps: steps)

    XCTAssertEqual(failed.answerToSend?.step, .level)
  }

  func testBringsARefusedAnswersQuestionBackAndHoldsTheAnswersAfterItUntilItsAnsweredAgain()
    throws
  {
    let followUps = try input(["answers": ["Five"], "question": "followUps"])
    var (refused, id) = try sendingNext(
      answered(start([.followUps]), followUps, steps: [.followUps]))
    refused.refuse(id, because: .refused)

    XCTAssertEqual(refused.current, .followUps)
    XCTAssertEqual(refused.refusedHere?.refusal, .refused)
    XCTAssertEqual(refused.givenHere, followUps)

    let fixed = answered(
      refused, try input(["answers": ["Twenty"], "question": "followUps"]), steps: [.followUps])

    XCTAssertEqual(fixed.current, .plan)
    XCTAssertNil(fixed.queue.refused)
  }

  func testSendsAPurposeTheLearnerWentBackToPastARefusedAnswer() throws {
    let work = try input(["purpose": "work", "question": "purpose"])
    let onFollowUps = try savingNext(
      answered(start([.purpose, .followUps]), work, steps: [.purpose, .followUps], waits: true),
      steps: [.followUps])
    let followUps = try input(["answers": ["Five"], "question": "followUps"])
    var (refused, id) = try sendingNext(answered(onFollowUps, followUps, steps: [.followUps]))
    refused.refuse(id, because: .refused)

    refused.back()
    let overview = try input(["purpose": "overview", "question": "purpose"])
    let purposeAgain = answered(refused, overview, steps: [.followUps], waits: true)

    XCTAssertEqual(purposeAgain.current, .purpose)
    XCTAssertEqual(purposeAgain.answerToSend?.answer, overview)
    XCTAssertEqual(try savingNext(purposeAgain, steps: [.followUps]).current, .followUps)
  }

  func testShowsARefusedQuestionAgainWhileAnAnswerAfterItWaits() throws {
    let followUps = try input(["answers": ["Five"], "question": "followUps"])
    var behind = answered(
      start([.followUps, .targetDate]), followUps, steps: [.followUps, .targetDate])
    behind.answer(
      try input(["question": "targetDate", "targetDate": NSNull()]), for: .targetDate,
      steps: [.followUps, .targetDate])
    var (refused, id) = try sendingNext(behind)
    refused.refuse(id, because: .refused)

    XCTAssertEqual(refused.current, .followUps)
    XCTAssertEqual(refused.queue.answers.count, 1)
    XCTAssertFalse(refused.waitsForAnswers)
  }

  func testAsksARefusedQuestionAgainAfterBackAndSendsNothingAfterItUntilItsAnswered() throws {
    let steps: [Step] = [.purpose, .level, .buddy, .followUps]
    let overview = try input(["purpose": "overview", "question": "purpose"])
    var onBuddy = answered(start(steps), overview, steps: steps)
    onBuddy.answer(try level, for: .level, steps: steps)
    let savedPurpose = try savingNext(onBuddy, steps: [.level, .buddy, .followUps])
    var (refused, id) = try sendingNext(savedPurpose)
    refused.refuse(id, because: .refused)

    XCTAssertEqual(refused.current, .level)

    var purposeAgain = refused
    purposeAgain.back()
    purposeAgain.answer(overview, for: .purpose, steps: [.level, .buddy, .followUps])

    XCTAssertEqual(purposeAgain.current, .level)
    XCTAssertNil(purposeAgain.answerToSend)

    let levelAgain = answered(purposeAgain, try level, steps: [.level, .buddy, .followUps])

    XCTAssertEqual(levelAgain.current, .buddy)
    XCTAssertEqual(levelAgain.answerToSend?.step, .level)
  }

  func testOpensTheEarlierScreenAtOnceWhileItsAnswerIsOnItsWayAndAnsweringItAgainReplacesIt()
    throws
  {
    let steps: [Step] = [.level, .studies, .watch]
    var back = answered(start(steps), try level, steps: steps)
    back.back()

    XCTAssertEqual(back.current, .level)
    XCTAssertEqual(back.givenHere, try level)

    let advanced = try input(["level": "advanced", "question": "level"])
    let again = answered(back, advanced, steps: steps)

    XCTAssertEqual(again.current, .studies)
    XCTAssertEqual(again.queue.answers.map(\.answer), [advanced])
  }

  func testQueuesANewAnswerBehindTheOneAlreadyOut() throws {
    let steps: [Step] = [.level, .studies, .watch]
    var (out, _) = try sendingNext(answered(start(steps), try level, steps: steps))
    out.back()
    let advanced = try input(["level": "advanced", "question": "level"])
    let again = answered(out, advanced, steps: steps)

    XCTAssertEqual(again.queue.answers.map(\.answer), [try level, advanced])
  }

  func testReturnsToTheTimeQuestionAfterADateOpenedFromItWithoutAddingToBack() throws {
    var onFollowUps = SetupAnswers(
      goalID: "goal", steps: [.followUps], history: [.targetDate, .level])
    onFollowUps.open(.targetDate)
    let answered = answered(
      onFollowUps, try input(["question": "targetDate", "targetDate": NSNull()]),
      steps: [.followUps])

    XCTAssertEqual(answered.current, .followUps)
    XCTAssertEqual(answered.history, [.targetDate, .level])
  }

  func testBackSkipsAStepTheServerNoLongerAsks() {
    var state = SetupAnswers(goalID: "goal", steps: [.level], history: [.purpose, .followUps])
    state.back { $0 != .followUps }

    XCTAssertEqual(state.current, .purpose)
    XCTAssertEqual(state.history, [])
  }

  func testBackReopensASavedAnswerUntilSetupMovesToAnotherGoal() throws {
    let work = try input(["purpose": "work", "question": "purpose"])
    var saved = try savingNext(
      answered(start([.purpose, .level]), work, steps: [.purpose, .level]), steps: [.level])
    saved.back()

    XCTAssertEqual(saved.current, .purpose)
    XCTAssertEqual(saved.givenHere, work)

    let (sending, id) = try sendingNext(answered(saved, work, steps: [.level]))
    var moved = sending
    moved.save(id, goalID: "other", steps: [.purpose])

    XCTAssertEqual(moved.current, .purpose)
    XCTAssertNil(moved.givenHere)
  }

  func testOpensOnTheAnswersSavedOnTheGoal() throws {
    func saved(_ json: String) throws -> SavedAnswers {
      try JSONDecoder().decode(SavedAnswers.self, from: Data(json.utf8))
    }

    let typed = try saved(#"{"reason":"work","reasonChoice":"other"}"#)
    XCTAssertEqual(typed.reason.reason, "other")
    XCTAssertEqual(typed.reason.words, "work")
    let picked = try saved(#"{"reason":"travel","reasonChoice":"travel"}"#)
    XCTAssertEqual(picked.reason.reason, "travel")
    XCTAssertEqual(picked.reason.words, "")
    XCTAssertNil(try saved(#"{}"#).reason.reason)

    let career = try saved(
      #"{"purpose":"careerChange","role":"Nurse","targetPosition":"Analyst","tasks":"Charts"}"#)
    XCTAssertEqual(career.purpose, "careerChange")
    XCTAssertEqual(career.role.role, "Nurse")
    XCTAssertEqual(career.role.second, "Analyst")

    let exam = try saved(
      #"{"examTarget":"score","targetScore":"720","followUps":[{"question":"Why?","answer":"A job"}],"answered":["level"]}"#
    )
    XCTAssertEqual(exam.target, "720")
    XCTAssertEqual(exam.followUps(["When?", "Why?"]), ["", "A job"])
    XCTAssertEqual(exam.levelChoice, LevelChoices.quickTest)
  }
}
