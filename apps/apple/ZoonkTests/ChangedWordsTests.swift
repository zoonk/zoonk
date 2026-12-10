import XCTest

@testable import Zoonk

final class ChangedWordsTests: XCTestCase {
  func testKeepsTheSharedStartAndEnd() {
    let (answer, correct) = ChangedWords.of(
      answer: "She works at the bank.", correct: "She has worked at the bank.")

    XCTAssertEqual(answer, ChangedWords(before: "She ", changed: "works ", after: "at the bank."))
    XCTAssertEqual(
      correct, ChangedWords(before: "She ", changed: "has worked ", after: "at the bank."))
  }

  func testTheSameSentenceChangesNothing() {
    let (answer, _) = ChangedWords.of(answer: "Hello there", correct: "Hello there")

    XCTAssertEqual(answer, ChangedWords(before: "Hello there", changed: "", after: ""))
  }

  func testSentencesWithoutSpacesCompareByCharacter() {
    let (answer, correct) = ChangedWords.of(answer: "我昨天吃饭", correct: "我昨天吃了饭")

    XCTAssertEqual(answer, ChangedWords(before: "我昨天吃", changed: "", after: "饭"))
    XCTAssertEqual(correct, ChangedWords(before: "我昨天吃", changed: "了", after: "饭"))
  }
}
