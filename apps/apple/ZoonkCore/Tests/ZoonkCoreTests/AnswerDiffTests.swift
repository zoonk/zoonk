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

  func testAWordLeftOutAndAWordAdded() {
    XCTAssertEqual(
      AnswerDiff.diff(answer: "Eu quero muito pão", correct: "Eu não quero pão"),
      [same("Eu "), right("não"), same(" quero "), wrong("muito"), same(" pão")])
  }

  func testNoDiffWhenOnlyCaseAndPunctuationDifferOrTheSentencesShareTooLittle() {
    XCTAssertNil(AnswerDiff.diff(answer: "dois pães por favor", correct: "Dois pães, por favor."))
    XCTAssertNil(AnswerDiff.diff(answer: "Boa noite", correct: "Quero dois pães, por favor."))
  }

  func testALanguageCorrectionMarksOnlyTheWordsThatChangeACommaOrACapitalIncluded() {
    XCTAssertEqual(
      AnswerDiff.correct("muitas familias, sem rede", to: "muitas famílias, sem rede"),
      [same("muitas "), wrong("familias"), right("famílias"), same(", sem rede")])
    XCTAssertEqual(
      AnswerDiff.correct("Além disso há", to: "Além disso, há"),
      [same("Além "), wrong("disso"), right("disso,"), same(" há")])
    XCTAssertEqual(
      AnswerDiff.correct("no brasil", to: "no Brasil"),
      [same("no "), wrong("brasil"), right("Brasil")])
  }

  func testCorrectionsArePlacedInTheLearnersOwnSentence() {
    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [correction("pão", "pães")], in: "Dois pão, por favor."),
      [same("Dois "), wrong("pão"), right("pães"), same(", por favor.")])

    XCTAssertEqual(
      AnswerDiff.place(
        corrections: [correction("pão,", "pães,"), correction("favor.", "favor!")],
        in: "Quero dois pão, por favor."),
      [
        same("Quero dois "), wrong("pão"), right("pães"), same(", por "), wrong("favor."),
        right("favor!"),
      ])

    XCTAssertNil(AnswerDiff.place(corrections: [correction("pao", "pães")], in: "Dois pão"))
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
