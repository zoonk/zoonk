import XCTest

@testable import Zoonk

final class ChangedWordsTests: XCTestCase {
  private func segments(_ words: ChangedWords) -> [[String]] {
    words.segments.map { [$0.text, $0.changed ? "changed" : "plain"] }
  }

  func testMarksOnlyTheSwappedWord() {
    let (answer, correct) = ChangedWords.of(answer: "I live here", correct: "I've lived here")

    XCTAssertEqual(segments(answer), [["I live", "changed"], [" here", "plain"]])
    XCTAssertEqual(segments(correct), [["I've lived", "changed"], [" here", "plain"]])
  }

  func testAMovedWordMarksOnlyWhatMoved() {
    let (answer, correct) = ChangedWords.of(
      answer: "Ich anrufe dich morgen", correct: "Ich rufe dich morgen an")

    XCTAssertEqual(
      segments(answer), [["Ich ", "plain"], ["anrufe", "changed"], [" dich morgen", "plain"]])
    XCTAssertEqual(
      segments(correct),
      [["Ich ", "plain"], ["rufe", "changed"], [" dich morgen ", "plain"], ["an", "changed"]])
  }

  func testAnAddedWordMarksOnlyThatWord() {
    let (answer, correct) = ChangedWords.of(
      answer: "Could you to help me?", correct: "Could you help me?")

    XCTAssertEqual(
      segments(answer), [["Could you ", "plain"], ["to", "changed"], [" help me?", "plain"]])
    XCTAssertEqual(segments(correct), [["Could you help me?", "plain"]])
  }

  func testSentencesWithoutSpacesCompareByCharacter() {
    let (answer, correct) = ChangedWords.of(answer: "我吃饭了", correct: "我吃了饭")

    XCTAssertEqual(segments(answer), [["我吃饭", "plain"], ["了", "changed"]])
    XCTAssertEqual(segments(correct), [["我吃", "plain"], ["了", "changed"], ["饭", "plain"]])
  }

  func testTheSameSentenceChangesNothing() {
    let (answer, correct) = ChangedWords.of(answer: "Ich bin hier", correct: "Ich bin hier")

    XCTAssertEqual(segments(answer), [["Ich bin hier", "plain"]])
    XCTAssertEqual(segments(correct), [["Ich bin hier", "plain"]])
  }
}
