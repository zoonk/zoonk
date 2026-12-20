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
    let steps: [Step] = [.level, .studies, .watch, .plan]
    let state = answered(start(steps), try level, steps: steps)

    XCTAssertEqual(state.current, .studies)
    XCTAssertEqual(state.history, [.level])
    XCTAssertEqual(state.queue.answers.map(\.step), [.level])
    XCTAssertEqual(state.stepsAhead(steps), [.studies, .watch, .plan])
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
    let steps: [Step] = [.studies, .watch, .listen, .buddy, .plan]
    var state = start(steps)
    state.answer(try skip, for: .studies, skipsProfile: true, steps: steps)

    XCTAssertEqual(state.current, .buddy)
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
    let steps: [Step] = [.level, .placement, .plan]
    let onPlacement = answered(
      start(steps), try input(["level": "none", "question": "level"]), steps: steps)

    XCTAssertEqual(onPlacement.current, .placement)
    XCTAssertTrue(onPlacement.waitsForAnswers)

    let saved = try savingNext(onPlacement, steps: [.plan])

    XCTAssertEqual(saved.current, .plan)
    XCTAssertFalse(saved.waitsForAnswers)
  }

  func testKeepsAnAnswerThatDecidesWhatFollowsOnItsScreenUntilItsSaved() throws {
    let steps: [Step] = [.reason, .level, .plan]
    let reason = try input(["question": "reason", "reason": "certificate"])
    let waiting = answered(start(steps), reason, steps: steps, waits: true)

    XCTAssertEqual(waiting.current, .reason)
    XCTAssertTrue(waiting.isWaiting)
    XCTAssertEqual(answered(waiting, try level, steps: steps), waiting)

    let saved = try savingNext(waiting, steps: [.level, .plan])

    XCTAssertEqual(saved.current, .level)
    XCTAssertEqual(saved.history, [.reason])
    XCTAssertFalse(saved.isWaiting)
  }

  func testGoesOnAtTheOtherGoalWhenTheAnswerMovedTheGoal() throws {
    let steps: [Step] = [.reason, .level, .plan]
    let reason = try input(["question": "reason", "reason": "certificate"])
    let waiting = answered(start(steps), reason, steps: steps, waits: true)
    let moved = try savingNext(waiting, steps: [.target, .level, .plan], goalID: "exam")

    XCTAssertEqual(moved.current, .target)
    XCTAssertEqual(moved.history, [])
    XCTAssertEqual(moved.goalID, "exam")
  }

  func testLetsTheLearnerGoBackFromAFailedWaitingAnswerAndAnswerThere() throws {
    let steps: [Step] = [.level, .examChoice, .plan]
    let choice = try input(["choices": NSNull(), "question": "examChoice"])
    let onChoice = answered(start(steps), try level, steps: steps)
    var (failed, _) = try sendingNext(answered(onChoice, choice, steps: steps, waits: true))
    failed.fail()

    failed.back()
    let advanced = try input(["level": "advanced", "question": "level"])
    let corrected = answered(failed, advanced, steps: steps)

    XCTAssertEqual(failed.current, .level)
    XCTAssertFalse(failed.isWaiting)
    XCTAssertEqual(corrected.current, .plan)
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
    let far = try input(["question": "targetDate", "targetDate": "2199-01-01"])
    var (refused, id) = try sendingNext(
      answered(start([.targetDate]), far, steps: [.targetDate]))
    refused.refuse(id, because: .refused)

    XCTAssertEqual(refused.current, .targetDate)
    XCTAssertEqual(refused.refusedHere?.refusal, .refused)
    XCTAssertEqual(refused.givenHere, far)

    let fixed = answered(
      refused, try input(["question": "targetDate", "targetDate": NSNull()]),
      steps: [.targetDate])

    XCTAssertEqual(fixed.current, .plan)
    XCTAssertNil(fixed.queue.refused)
  }

  func testSendsACountryTheLearnerWentBackToPastARefusedDate() throws {
    let brazil = try input(["country": "BR", "question": "contentCountry"])
    let onDate = try savingNext(
      answered(
        start([.contentCountry, .targetDate]), brazil, steps: [.contentCountry, .targetDate],
        waits: true),
      steps: [.targetDate])
    let far = try input(["question": "targetDate", "targetDate": "2199-01-01"])
    var (refused, id) = try sendingNext(answered(onDate, far, steps: [.targetDate]))
    refused.refuse(id, because: .refused)

    refused.back()
    let portugal = try input(["country": "PT", "question": "contentCountry"])
    let countryAgain = answered(refused, portugal, steps: [.targetDate], waits: true)

    XCTAssertEqual(countryAgain.current, .contentCountry)
    XCTAssertEqual(countryAgain.answerToSend?.answer, portugal)
    XCTAssertEqual(try savingNext(countryAgain, steps: [.targetDate]).current, .targetDate)
  }

  func testShowsARefusedQuestionAgainWhileAnAnswerAfterItWaits() throws {
    let far = try input(["question": "targetDate", "targetDate": "2199-01-01"])
    var behind = answered(start([.targetDate, .level]), far, steps: [.targetDate, .level])
    behind.answer(try level, for: .level, steps: [.targetDate, .level])
    var (refused, id) = try sendingNext(behind)
    refused.refuse(id, because: .refused)

    XCTAssertEqual(refused.current, .targetDate)
    XCTAssertEqual(refused.queue.answers.count, 1)
    XCTAssertFalse(refused.waitsForAnswers)
  }

  func testAsksARefusedQuestionAgainAfterBackAndSendsNothingAfterItUntilItsAnswered() throws {
    let steps: [Step] = [.contentCountry, .level, .buddy, .plan]
    let country = try input(["country": "BR", "question": "contentCountry"])
    var onBuddy = answered(start(steps), country, steps: steps)
    onBuddy.answer(try level, for: .level, steps: steps)
    let savedCountry = try savingNext(onBuddy, steps: [.level, .buddy, .plan])
    var (refused, id) = try sendingNext(savedCountry)
    refused.refuse(id, because: .refused)

    XCTAssertEqual(refused.current, .level)

    var countryAgain = refused
    countryAgain.back()
    countryAgain.answer(country, for: .contentCountry, steps: [.level, .buddy, .plan])

    XCTAssertEqual(countryAgain.current, .level)
    XCTAssertNil(countryAgain.answerToSend)

    let levelAgain = answered(countryAgain, try level, steps: [.level, .buddy, .plan])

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
    var onPlan = SetupAnswers(goalID: "goal", steps: [.plan], history: [.targetDate, .level])
    onPlan.open(.targetDate)
    let answered = answered(
      onPlan, try input(["question": "targetDate", "targetDate": NSNull()]), steps: [.plan])

    XCTAssertEqual(answered.current, .plan)
    XCTAssertEqual(answered.history, [.targetDate, .level])
  }

  func testBackReopensASavedAnswerUntilSetupMovesToAnotherGoal() throws {
    let country = try input(["country": "BR", "question": "contentCountry"])
    var saved = try savingNext(
      answered(start([.contentCountry, .level]), country, steps: [.contentCountry, .level]),
      steps: [.level])
    saved.back()

    XCTAssertEqual(saved.current, .contentCountry)
    XCTAssertEqual(saved.givenHere, country)

    let (sending, id) = try sendingNext(answered(saved, country, steps: [.level]))
    var moved = sending
    moved.save(id, goalID: "other", steps: [.contentCountry])

    XCTAssertEqual(moved.current, .contentCountry)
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

    let exam = try saved(#"{"examTarget":"score","targetScore":"720","answered":["level"]}"#)
    XCTAssertEqual(exam.target, "720")
    XCTAssertEqual(exam.levelChoice, LevelChoices.quickTest)
  }
}
