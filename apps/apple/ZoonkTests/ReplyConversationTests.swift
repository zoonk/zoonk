import XCTest

@testable import Zoonk

final class ReplyConversationTests: XCTestCase {
  private struct Conversation: Decodable {
    let targetLanguage: String
    let steps: [LessonStep]
  }

  private func fixtures() throws -> [Conversation] {
    let url = try XCTUnwrap(
      Bundle(for: Self.self).url(forResource: "reply-conversations", withExtension: "json"))
    let conversations = try JSONDecoder().decode(
      [String: Conversation].self, from: Data(contentsOf: url))

    return Array(conversations.values)
  }

  @MainActor
  func testReturningToAConversationIsSilentUntilTheLearnerPressesPlay() async throws {
    let conversation = try XCTUnwrap(fixtures().first)
    let lines = conversation.steps.compactMap {
      ReplyLine(step: $0, language: conversation.targetLanguage)
    }
    let first = try XCTUnwrap(lines.first)
    let next = try XCTUnwrap(lines.dropFirst().first)
    let prompt = LessonPromptAudio()
    var played: [String] = []
    var automatic: [Bool] = []
    let audio = LessonAudio(
      play: { _, _, _, _ in .ended },
      speak: { line, _, _, autoplay, _ in
        played.append(line.text)
        automatic.append(autoplay)
      }, stop: { _ in })

    prompt.arrive(first, autoplay: false, audio: audio)
    XCTAssertNil(prompt.playingLine)
    prompt.arrive(next, autoplay: true, audio: audio)
    try await waitForTestCondition { prompt.playingLine == nil }
    for line in [first, next] {
      prompt.arrive(line, autoplay: true, audio: audio)
      XCTAssertNil(prompt.playingLine)
    }
    prompt.toggle(first, audio: audio)
    try await waitForTestCondition { prompt.playingLine == nil }
    XCTAssertEqual(played, [next.line.text, first.line.text])
    XCTAssertEqual(automatic, [true, false])
  }

  func testASavedMissReopensForOneCorrectionAndNeverRepeatsAtTheEnd() throws {
    for conversation in try fixtures() {
      let steps = conversation.steps
      for step in steps {
        guard case .language(let exercise, _) = step.content else {
          return XCTFail("The conversation was skipped")
        }
        let words = exercise.sentenceWordOptions.map(\.word)
        let right = LessonAnswer.reply(arrangedWords: words)
        XCTAssertEqual(LessonGrading.grade(right, step: step)?.isCorrect, true)
        XCTAssertEqual(
          try JSONDecoder().decode(LessonAnswer.self, from: JSONEncoder().encode(right)), right)
      }

      let first = try XCTUnwrap(steps.first)
      guard case .language(let exercise, _) = first.content else { return XCTFail() }
      let bank = exercise.wordBankOptions.map(\.word)
      let wrong = LessonAnswer.reply(arrangedWords: [bank[0]])
      XCTAssertNil(LessonGrading.grade(wrong, step: first), "the server judges every reply miss")
      let miss = LessonStepResult(
        isCorrect: false, answerText: bank[0], correctAnswer: exercise.sentence?.sentence,
        feedback: nil)
      var state = LessonPlayerState(lessonId: "lesson", steps: steps)
      state.resume(from: [
        LessonRunAnswer(stepId: first.id, answeredAt: .now, answer: wrong, result: miss)
      ])
      XCTAssertTrue(state.isSelfCorrecting)
      XCTAssertEqual(state.currentAnswer, wrong)
      let again = LessonAnswer.reply(arrangedWords: [bank[1]])
      state.select(again, for: first.id)
      state.resolve(
        first.id,
        result: LessonStepResult(
          isCorrect: false, answerText: bank[1], correctAnswer: exercise.sentence?.sentence,
          feedback: nil))
      XCTAssertEqual(state.phase, .feedback)
      state.continueLesson()
      XCTAssertEqual(state.currentStep?.id, steps[1].id)
      XCTAssertEqual(state.queue, steps.map(\.id))
    }
  }
}
