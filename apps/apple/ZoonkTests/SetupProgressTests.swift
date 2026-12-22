import XCTest

@testable import Zoonk

/// Main's `setup-progress.test.ts`: the bar counts what the goal's card and About you's intro said.
final class SetupProgressTests: XCTestCase {
  private func progress(_ answers: SetupAnswers, _ steps: [SetupProgress.Step]) -> SetupProgress? {
    SetupProgress(
      current: answers.current, answered: answers.answeredThisVisit, steps: steps,
      isLanguage: false)
  }

  func testCountsOnlyThisVisitsQuestionsOfTheCountTheLearnerWasTold() throws {
    // The country was settled before, so the card says one question, which has no bar.
    var answers = SetupAnswers(
      goalID: "goal", steps: [.level, .work, .tools, .plan], history: [.contentCountry])
    XCTAssertNil(progress(answers, [.level, .work, .tools, .plan]))

    let level = try JSONDecoder().decode(
      OnboardingAnswer.self, from: Data(#"{"question":"level","level":"basic"}"#.utf8))
    answers.answer(level, for: .level, waits: false, steps: [.level, .work, .tools, .plan])

    let aboutYou = try XCTUnwrap(progress(answers, [.work, .tools, .plan]))
    XCTAssertEqual(aboutYou.current, 0)
    XCTAssertEqual(aboutYou.total, 2)
  }
}
