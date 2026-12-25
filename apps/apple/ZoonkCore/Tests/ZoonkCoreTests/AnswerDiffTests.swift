import XCTest

@testable import ZoonkCore

/// Main's `answer-diff` cases: the verdict bar's answer line must read the same on every platform.
final class AnswerDiffTests: XCTestCase {
  private typealias Part = VerdictDiff.Part

  func testTheLearnersWrongWordComesBeforeTheRightOneInsideTheRightSentence() {
    XCTAssertEqual(
      AnswerDiff.diff(answer: "Quero dois pão por favor", correct: "Quero dois pães, por favor."),
      [same("Quero dois "), wrong("pão"), right("pães"), same(", por favor.")])
  }

  func testPunctuationAtAChangedWordsEndsIsNeverStruckOrFixed() {
    XCTAssertEqual(
      AnswerDiff.diff(
        answer: "The electron is drawn as a orbit.", correct: "The electron is drawn as a cloud."),
      [same("The electron is drawn as a "), wrong("orbit"), right("cloud"), same(".")])

    XCTAssertEqual(
      AnswerDiff.diff(
        answer: "Quando chove o ônibus chegou.", correct: "“Quando chovia, o ônibus chegou.”"),
      [same("“Quando "), wrong("chove"), right("chovia"), same(", o ônibus chegou.”")])
  }

  func testAMissingMarkThatStandsAloneIsShownAsAdded() {
    XCTAssertEqual(
      AnswerDiff.diff(
        answer: "Bonjour je m'appele Marie et toi",
        correct: "Bonjour ! Je m'appelle Marie, et toi ?"),
      [
        same("Bonjour "), right("!"), same(" Je "), wrong("m'appele"), right("m'appelle"),
        same(" Marie, et toi "), right("?"),
      ])

    XCTAssertEqual(
      AnswerDiff.diff(
        answer: "Bonjour m'appelle Marie", correct: "Bonjour ! Je m'appelle Marie"),
      [same("Bonjour "), right("! Je"), same(" m'appelle Marie")])
  }

  func testAWordLeftOutAndAWordAdded() {
    XCTAssertEqual(
      AnswerDiff.diff(answer: "Eu quero muito pão", correct: "Eu não quero pão"),
      [same("Eu "), right("não"), same(" quero "), wrong("muito"), same(" pão")])
  }

  func testNoDiffWhenOnlyCaseAndPunctuationDifferOrTheSentencesShareTooLittle() {
    XCTAssertNil(AnswerDiff.diff(answer: "dois pães por favor", correct: "Dois pães, por favor."))
    XCTAssertNil(AnswerDiff.diff(answer: "Boa noite", correct: "Quero dois pães, por favor."))
  }

  func testCorrectionsArePlacedInTheLearnersOwnSentence() {
    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [correction("pão", "pães")], in: "Dois pão, por favor."),
      [same("Dois "), wrong("pão"), right("pães"), same(", por favor.")])

    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [correction("pão,", "pães,"), correction("fabor.", "favor!")],
        in: "Quero dois pão, por fabor."),
      [
        same("Quero dois "), wrong("pão"), right("pães"), same(", por "), wrong("fabor"),
        right("favor"), same("!"),
      ])

    XCTAssertNil(AnswerDiff.place(corrections: [correction("pao", "pães")], in: "Dois pão"))

    XCTAssertEqual(
      AnswerDiff.place(corrections: [correction("a", "an")], in: "I ate a apple."),
      [same("I ate "), wrong("a"), right("an"), same(" apple.")])
  }

  func testAWideCorrectionStrikesOnlyTheWordsItChanges() {
    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [
          correction("There is two bedroom", "There are two bedrooms"),
          correction("there are a big kitchen", "there is a big kitchen"),
        ],
        in: "There is two bedroom and there are a big kitchen."),
      [
        same("There "), wrong("is"), right("are"), same(" two "), wrong("bedroom"),
        right("bedrooms"), same(" and there "), wrong("are"), right("is"),
        same(" a big kitchen."),
      ])
  }

  func testAWordThatDiffersOnlyInCaseOrPunctuationIsNotStruck() {
    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [correction("there is two bedrooms", "There are two bedrooms.")],
        in: "there is two bedrooms"),
      [same("There "), wrong("is"), right("are"), same(" two bedrooms.")])
  }

  func testTheSpacesAtACorrectionsEndsStayInTheSentence() {
    XCTAssertEqual(
      AnswerDiff.place(corrections: [correction("is ", "are ")], in: "There is two rooms."),
      [same("There "), wrong("is"), right("are"), same(" two rooms.")])
  }

  func testAChangeInAScriptWithoutSpacesNarrowsToTheCharactersThatDiffer() {
    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [correction("私は犬が好きです。", "私は猫が好きです。")], in: "私は犬が好きです。"),
      [same("私は"), wrong("犬"), right("猫"), same("が好きです。")])
  }

  func testAShortStruckWordAndItsFixNeverSplitAcrossLines() {
    let nbsp = "\u{00A0}"

    XCTAssertEqual(
      VerdictDiff.spaced([same("o que "), wrong("precisa"), right("precisam")]).map(\.text),
      ["o que ", "precisa", nbsp, "precisam"])
    XCTAssertEqual(
      VerdictDiff.spaced([wrong("as pessoa"), right("às pessoas")]).map(\.text),
      ["as\(nbsp)pessoa", nbsp, "às\(nbsp)pessoas"])

    for pair in [("vire-se", "vire-te já"), ("食べるました", "食べました")] {
      let held = VerdictDiff.spaced([wrong(pair.0), right(pair.1)]).map(\.text).joined()
      XCTAssertEqual(LineBreaks.pieces(of: held), [held])
    }

    let long = String(repeating: "a ", count: 12)
    XCTAssertEqual(
      VerdictDiff.spaced([wrong(long), right(long)]).map(\.text), [long, " ", long])
  }

  private func same(_ text: String) -> Part { Part(kind: .same, text: text) }
  private func wrong(_ text: String) -> Part { Part(kind: .wrong, text: text) }
  private func right(_ text: String) -> Part { Part(kind: .right, text: text) }

  private func correction(_ wrong: String, _ right: String) -> LessonStepResult.Correction {
    LessonStepResult.Correction(wrong: wrong, right: right)
  }
}

/// Main's `getVerdictReason` cases: the bar's one reason.
final class VerdictReasonTests: XCTestCase {
  func testAShortReasonStaysWholeWithNothingMoreToExplain() {
    let reason = VerdictReason.of("After **dois** the noun is plural.", language: "en")

    XCTAssertEqual(reason.reason, "After **dois** the noun is plural.")
    XCTAssertFalse(reason.more)
  }

  func testALongReasonGivesItsFirstSentenceAndLeavesTheRestToExplain() {
    let feedback =
      "A photon's energy grows as its wavelength shrinks. "
      + String(repeating: "Violet has the shortest waves of these four colors. ", count: 4)
    let reason = VerdictReason.of(feedback, language: "en")

    XCTAssertEqual(reason.reason, "A photon's energy grows as its wavelength shrinks.")
    XCTAssertTrue(reason.more)
  }

  func testNeverCutsASentenceInsideMathAndLeavesListsToExplain() {
    let math =
      "Since $E = h \\cdot f. \(String(repeating: "x", count: 200))$ holds, the energy grows."

    XCTAssertNil(VerdictReason.of(math, language: "en").reason)
    XCTAssertTrue(VerdictReason.of(math, language: "en").more)
    XCTAssertNil(VerdictReason.of("- one\n- two", language: "en").reason)
    XCTAssertTrue(VerdictReason.of("- one\n- two", language: "en").more)
  }
}
