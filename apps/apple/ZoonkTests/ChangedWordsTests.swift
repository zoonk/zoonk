import XCTest

@testable import Zoonk

final class ChangedWordsTests: XCTestCase {
  func testMarksOnlyTheWordsBetweenWhatBothShare() {
    let (answer, correct) = ChangedWords.of(
      answer: "I live here since 2020.", correct: "I've lived here since 2020.")

    XCTAssertEqual(answer, ChangedWords(before: "", changed: "I live ", after: "here since 2020."))
    XCTAssertEqual(
      correct, ChangedWords(before: "", changed: "I've lived ", after: "here since 2020."))
  }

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
}
