import XCTest

@testable import ZoonkCore

final class TextEditTests: XCTestCase {
  func testInsertionAtEndFitsOrIsRefused() {
    XCTAssertEqual(TextEdit(from: "abc", to: "abcd").fitted(to: 4).text, "abcd")
    XCTAssertEqual(TextEdit(from: "abc", to: "abcd").fitted(to: 3).text, "abc")
  }

  func testInsertionInFullFieldKeepsTheSuffixAndCaret() {
    let fitted = TextEdit(from: "abcdef", to: "abcXdef").fitted(to: 6)

    XCTAssertEqual(fitted.text, "abcdef")
    XCTAssertEqual(fitted.caret, 3)
  }

  func testOverflowingPasteUsesOnlyTheRoomAvailable() {
    let fitted = TextEdit(from: "abcd", to: "abXYZcd").fitted(to: 6)

    XCTAssertEqual(fitted.text, "abXYcd")
    XCTAssertEqual(fitted.caret, 4)
  }

  func testReplacingASelectionMakesRoomForNewText() {
    let fitted = TextEdit(from: "abcdef", to: "abXYZef").fitted(to: 6)

    XCTAssertEqual(fitted.text, "abXYef")
    XCTAssertEqual(fitted.caret, 4)
  }

  func testAPasteOverASelectionThatEndsAlikeKeepsItsFirstCharacters() {
    let proposed = "abcBox"
    let fitted = TextEdit(from: "abcwx", to: proposed, insertionEnd: proposed.endIndex)
      .fitted(to: 5)

    XCTAssertEqual(fitted.text, "abcBo")
    XCTAssertEqual(fitted.caret, 5)
  }

  func testCaretDisambiguatesAnInsertionBesideIdenticalText() {
    let proposed = "abbbc"
    let caret = proposed.index(proposed.startIndex, offsetBy: 2)
    let fitted = TextEdit(from: "abbc", to: proposed, insertionEnd: caret).fitted(to: 4)

    XCTAssertEqual(fitted.text, "abbc")
    XCTAssertEqual(fitted.caret, 1)
  }

  func testEmojiAndComposedCharactersFitWholeOrStayOut() {
    XCTAssertEqual(TextEdit(from: "ab", to: "a😀b").fitted(to: 4).text, "a😀b")
    XCTAssertEqual(TextEdit(from: "ab", to: "a😀b").fitted(to: 3).text, "ab")
    XCTAssertEqual(TextEdit(from: "ab", to: "ae\u{301}b").fitted(to: 3).text, "ab")
    XCTAssertEqual(TextEdit(from: "ae", to: "ae\u{301}").fitted(to: 2).text, "ae")
    XCTAssertEqual(TextEdit(from: "", to: "😀👍🏽").fitted(to: 5).text, "😀")
  }

  func testOnlyNewDigitsFillTheRemainingRoom() {
    let fitted = TextEdit(from: "1234", to: "12a5 6²7834").fitted(to: 6, digitsOnly: true)

    XCTAssertEqual(fitted.text, "125634")
    XCTAssertEqual(fitted.caret, 4)
  }

  func testAnExistingOverLimitValueCanBeShortened() {
    XCTAssertEqual(TextEdit(from: "abcd", to: "acd").fitted(to: 2).text, "acd")
  }

  func testCharactersLeftShowOnlyInTheLastFifthUpToAHundred() {
    let cases: [(limit: Int, firstShown: Int)] = [(2000, 100), (200, 40), (120, 24), (30, 6)]

    for (limit, firstShown) in cases {
      let justBefore = String(repeating: "a", count: limit - firstShown - 1)
      let atWindow = String(repeating: "a", count: limit - firstShown)

      XCTAssertNil(CharactersLeft.shown(in: justBefore, limit: limit), "limit \(limit)")
      XCTAssertEqual(CharactersLeft.shown(in: atWindow, limit: limit), firstShown, "limit \(limit)")
    }

    XCTAssertEqual(CharactersLeft.shown(in: String(repeating: "a", count: 120), limit: 120), 0)
  }

  func testCharactersLeftCountUTF16UnitsAsTheCapDoes() {
    // Ten waves are 20 units: 4 left of 24, inside its last 5. Counted as characters, 14 would show none.
    XCTAssertEqual(CharactersLeft.shown(in: String(repeating: "👋", count: 10), limit: 24), 4)
  }
}
