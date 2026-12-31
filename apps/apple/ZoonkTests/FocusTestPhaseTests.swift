import XCTest

@testable import Zoonk

/// Main's `focus-test-phase.test.ts`: which screen the Focus test shows from its placement read.
final class FocusTestPhaseTests: XCTestCase {
  private let question = PracticeQuestion(itemId: "i1", format: .multipleChoice, question: "Q?")

  func testInvitesALearnerWhoHasntStartedWithTheSittingItWouldOpen() throws {
    let test = try focusTest(offer: offer)

    XCTAssertEqual(phase(.done, test, opening: true), .invitation(test))
  }

  func testShowsTheResultOnceTheLearnerHasAnswersAndNoSittingIsOpen() throws {
    let test = try focusTest(offer: offer, checkpoint: checkpoint)

    XCTAssertEqual(phase(.done, test, opening: true), .checkpoint(test))
  }

  func testAsksTheNextQuestionRightAfterAStartOrAnAnswer() throws {
    let test = try focusTest(sitting: sitting(answered: 3))

    guard case .question(let asked) = phase(.asking, test, next: question, opening: false) else {
      return XCTFail("Expected the question")
    }

    XCTAssertEqual(asked.question.itemId, "i1")
    XCTAssertEqual(asked.sitting.answered, 3)
    XCTAssertTrue(phase(.asking, test, next: question, opening: true).isAsking(asked))

    let newer = try focusTest(sitting: sitting(answered: 0, id: "sitting-2"))
    XCTAssertFalse(phase(.asking, newer, next: question, opening: true).isAsking(asked))
    let sent = FocusSubmission(asked, answer: .dontKnow, durationMs: 1307)
    let defaults = ownDefaults()
    sent.keep(in: defaults)
    XCTAssertEqual(FocusSubmission.restore(asked, in: defaults), sent)
    guard case .question(let fresh) = phase(.asking, newer, next: question, opening: true) else {
      return XCTFail("Expected the question again")
    }
    XCTAssertNil(FocusSubmission.restore(fresh, in: defaults))
  }

  func testALearnerWhoComesBackToASittingWithAnswersGoesOnAtItsNextQuestion() throws {
    let test = try focusTest(sitting: sitting(answered: 3))

    guard case .question(let asked) = phase(.asking, test, next: question, opening: true) else {
      return XCTFail("Expected the next question")
    }

    XCTAssertEqual(asked.sitting.answered + 1, 4)
  }

  func testASittingLeftBeforeItsFirstAnswerGoesOnAtItsQuestion() throws {
    let test = try focusTest(sitting: sitting(answered: 0), offer: offer)

    guard case .question = phase(.asking, test, next: question, opening: true) else {
      return XCTFail("Expected the question")
    }
  }

  func testEndsASittingThatHasNothingMoreToAsk() throws {
    let test = try focusTest(sitting: sitting(answered: 4))

    XCTAssertEqual(phase(.done, test, opening: false), .ended(try XCTUnwrap(test.sitting)))
  }

  func testWaitsWhileQuestionsAreWrittenAndSaysWhetherThereAreAnswersToUse() throws {
    let started = try focusTest(sitting: sitting(answered: 0), checkpoint: checkpoint)

    XCTAssertEqual(
      phase(.waitingForQuestions, started, opening: false),
      .waiting(answered: true, failure: nil, sitting: started.sitting))
    XCTAssertEqual(
      phase(.preparing, nil, opening: false), .waiting(answered: false, failure: nil))
  }

  func testStillInvitesWhileThePlanIsWrittenWhenTheSittingsSizeIsKnown() throws {
    let test = try focusTest(offer: offer)

    XCTAssertEqual(phase(.preparing, test, opening: true), .invitation(test))
  }

  func testHasNothingToShowForAGoalWithNoTestOrATestWithNothingToAsk() throws {
    XCTAssertEqual(phase(.done, nil, opening: true), .unavailable)
    XCTAssertEqual(phase(.done, try focusTest(), opening: true), .unavailable)
    let failed = try focusTest(sitting: sitting(answered: 0))
    XCTAssertEqual(
      phase(.failed, failed, opening: false),
      .waiting(answered: false, failure: .generation, sitting: failed.sitting),
      "A writer that failed offers Try again")
  }

  private func phase(
    _ status: Components.Schemas.PlacementStatus, _ focusTest: FocusTest?,
    next: PracticeQuestion? = nil, opening: Bool
  ) -> FocusTestPhase {
    FocusTestPhase(
      status: status, focusTest: focusTest, next: next, labels: .trueFalse, opening: opening)
  }

  private let offer = #"{"length":"quick","minutes":6,"questions":6}"#
  private let checkpoint = #"{"focus":null,"fromEarlierAnswers":false,"lessonsSkipped":4}"#

  private func sitting(answered: Int, id: String = "sitting-1") -> String {
    #"{"id":"\#(id)","questions":15,"answered":\#(answered),"minutes":15,"subject":null,"hint":null}"#
  }

  private func focusTest(
    sitting: String = "null", offer: String = "", checkpoint: String = "null"
  ) throws -> FocusTest {
    let json = #"""
      {"checkpoint":\#(checkpoint),"offers":[\#(offer)],
      "sitting":\#(sitting),"subjects":[],"suggestsFocus":true}
      """#

    return try JSONDecoder().decode(FocusTest.self, from: Data(json.utf8))
  }
}
