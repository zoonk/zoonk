import SwiftUI
import XCTest

@testable import Zoonk

/// The spoken words are the web's and Android's, in English (the simulator's language).
final class LessonMathTests: XCTestCase {
  private let gap = "\u{00A0}"

  private func drawn(_ latex: String) -> String {
    String(LessonMath.typeset(latex).text.characters)
  }

  private func spoken(_ latex: String) -> String? {
    LessonMath.typeset(latex).spoken
  }

  private func offsets(_ latex: String) -> [(String, CGFloat)] {
    let typeset = LessonMath.typeset(latex).text

    return typeset.runs.map {
      (
        String(typeset[$0.range].characters),
        $0[AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] ?? 0
      )
    }
  }

  func testRaisesExponentsAndLowersIndicesAndSaysThemInWords() {
    let runs = offsets("x^{2} + a_1")

    XCTAssertEqual(drawn("x^{2} + a_1"), "x2\(gap)+\(gap)a1")
    XCTAssertGreaterThan(runs.first { $0.0 == "2" }?.1 ?? 0, 0)
    XCTAssertLessThan(runs.first { $0.0 == "1" }?.1 ?? 0, 0)
    XCTAssertEqual(spoken("x^2"), "x squared")
    XCTAssertEqual(spoken("a^3"), "a cubed")
    XCTAssertEqual(spoken("x_1 + y_1"), "x sub 1 + y sub 1")
    XCTAssertEqual(spoken("2^{10}"), "2 to the power of 10")
    XCTAssertEqual(spoken(#"90^\circ"#), "90°")
  }

  func testSetsFractionsWithASlashAndReadsThemAsOver() {
    XCTAssertEqual(
      drawn(#"\dfrac{30}{120} = \dfrac{1}{4} = 25\%"#),
      "30\u{2044}120\(gap)=\(gap)1\u{2044}4\(gap)=\(gap)25%")
    XCTAssertEqual(
      spoken(#"\dfrac{30}{120} = \dfrac{1}{4} = 25\%"#), "30 over 120 = 1 over 4 = 25%")
  }

  func testLongEquationsCanWrapBeforeOperatorsWithoutSplittingNumbers() {
    let equation = drawn("12x + 345 - 18x + 237 = 42x + 6")
    XCTAssertTrue(equation.contains("237\u{2005}=\(gap)42x"))
  }

  func testQuadraticFormulaCanWrapBeforeTheRadicalWithoutSplittingTheDenominator() {
    XCTAssertEqual(
      drawn(#"x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"#),
      "x\(gap)=\(gap)(−b ±\(gap)√(b2\(gap)−\(gap)4ac))/(2a)")
  }

  func testNamesARootByItsIndexAndSetsTheIndexRaised() {
    XCTAssertEqual(drawn(#"\sqrt[3]{8}"#), "3√8")
    XCTAssertGreaterThan(offsets(#"\sqrt[3]{8}"#).first { $0.0 == "3" }?.1 ?? 0, 0)
    XCTAssertEqual(spoken(#"\sqrt[3]{8}"#), "cube root of 8")
    XCTAssertEqual(spoken(#"\sqrt[4]{16}"#), "4th root of 16")
    XCTAssertEqual(spoken(#"\sqrt[2]{9}"#), "square root of 9")
    XCTAssertEqual(spoken("\\sqrt\t[3]{8}"), "cube root of 8")
    XCTAssertEqual(drawn(#"\sqrt{x+1} \leq \pi"#), "√(x\(gap)+\(gap)1)\(gap)≤\(gap)π")
    XCTAssertEqual(spoken(#"v = \sqrt{\frac{GM}{r}}"#), "v = square root of GM over r")
  }

  func testDrawsAndSaysTheAccentThatChangesWhatALetterMeans() {
    XCTAssertEqual(drawn(#"\bar{x}"#), "x\u{0304}")
    XCTAssertEqual(
      drawn(#"\vec{v} = \overrightarrow{AB}"#), "v\u{20D7}\(gap)=\(gap)A\u{20D7}B\u{20D7}")
    XCTAssertEqual(drawn(#"\hat p"#), "p\u{0302}")
    XCTAssertEqual(spoken(#"\bar{x}"#), "x bar")
    XCTAssertEqual(spoken(#"\vec{v} = \dot{x}"#), "vector v = x dot")
    XCTAssertEqual(spoken(#"\hat{p}"#), "p hat")
    XCTAssertEqual(spoken(#"\tilde{x}"#), "x tilde")
  }

  func testKeepsTextUprightAndMarksUnderlinedDigits() {
    let underline = LessonMath.typeset(#"0.0\underline{5}3"#).text
    let underlined = underline.runs
      .filter { $0[AttributeScopes.SwiftUIAttributes.UnderlineStyleAttribute.self] != nil }
      .map { String(underline[$0.range].characters) }

    XCTAssertEqual(
      drawn(#"\text{R\$}\ 50 \div 10 = \text{R\$}\ 5"#), "R$ 50\(gap)÷\(gap)10\(gap)=\(gap)R$ 5"
    )
    XCTAssertEqual(
      spoken(#"\lambda\ (\text{nm}) = \dfrac{1240}{E\ (\text{eV})}"#), "λ (nm) = 1240 over E (eV)")
    XCTAssertEqual(String(underline.characters), "0.053")
    XCTAssertEqual(underlined, ["5"])
  }

  func testAcceptsOverEscapedCommandsAsMainDoes() {
    XCTAssertEqual(drawn(#"a \\rightarrow b"#), drawn(#"a \rightarrow b"#))
  }

  func testKeepsFormulaSymbolsAndTheirReadingAcrossPlayers() throws {
    struct Example: Decodable {
      let latex: String
      let symbols: String
      let spoken: String
    }

    let file = testSourceURL().deletingLastPathComponent()
      .appending(path: "../../../packages/learn/src/rich-text/native-math-fixtures.json")
    for example in try JSONDecoder().decode([Example].self, from: Data(contentsOf: file)) {
      XCTAssertEqual(
        drawn(example.latex).filter { !$0.isWhitespace }, example.symbols, example.latex)
      XCTAssertEqual(spoken(example.latex), example.spoken, example.latex)
    }
  }

  func testCrossesOutOnlyTheCancelledFactorsInsideAFraction() {
    let text = LessonMath.typeset(#"\frac{\cancel{2} \cdot 3}{\bcancel{2} \cdot 5}"#).text
    let marks = FormulaMark.spans(in: text)
    let shown = String(text.characters) as NSString
    XCTAssertEqual(marks.map(\.kind), [.rising, .falling])
    XCTAssertEqual(marks.map { shown.substring(with: NSRange($0.range)) }, ["2", "2"])
  }

  func testKeepsTheCancellationAndLabelWhenAThinSpaceBecomesNonbreaking() {
    let text = LessonMath.typeset(#"\cancel{\xrightarrow{a}}"#).text
    XCTAssertEqual(String(text.characters), "\(gap)⟶a\(gap)")
    XCTAssertEqual(FormulaMark.spans(in: text).map(\.kind), [.rising, .stack(1)])
  }

  @MainActor
  func testCheckpointAnswerKeepsTheCancellationOnTheRightFactor() throws {
    let value = LessonRichText.typeset(#"$\cancel{2} \cdot 3$"#)
    let math = RichInline(localized: PracticeAnswerText.rightAnswer, inserting: [value.isolated])
    let mark = try XCTUnwrap(FormulaMark.spans(in: math.text).first)
    let shown = String(math.text.characters) as NSString
    XCTAssertEqual(shown.substring(with: NSRange(mark.range)), "2")
    XCTAssertEqual(FormulaMark.spans(in: math.text).map(\.kind), [.rising])
    XCTAssertEqual(math.said, "Right answer: 2 crossed out × 3")
  }

  func testRaisesNestedPowersRelativeToTheirBase() {
    for formula in [#"e^{-x^2/2}"#, #"\frac{mv^2}{r}"#, #"\frac{-b \pm \sqrt{b^2-4ac}}{2a}"#] {
      let runs = offsets(formula)
      let power = runs.firstIndex { $0.0 == "2" } ?? 0
      XCTAssertGreaterThan(power, 0, formula)
      if power > 0 { XCTAssertGreaterThan(runs[power].1, runs[power - 1].1, formula) }
    }
  }

  func testKeepsAWordLabelAndItsBaseTogetherBetweenSpokenPhrases() {
    let line = LessonRichText.typeset(
      #"Given $x^2$, $\overset{\text{a very long label}}{x}$, then continue."#)
    let parts = FormulaText.split(line.text)
    XCTAssertEqual(parts?.map(\.display), [false, true, false])
    XCTAssertEqual(
      parts?.map(\.inline.said),
      ["Given x squared,", "a very long label above x,", "then continue."])
  }

  func testDisplayMathKeepsItsPunctuationAndTheSurroundingInlineSpeech() {
    let line = LessonRichText.typeset(#"Given $x^2$, $$x = 1$$, then continue."#)
    let parts = FormulaText.split(line.text)
    XCTAssertEqual(parts?.map(\.display), [false, true, false])
    XCTAssertEqual(parts?.map(\.inline.said), ["Given x squared,", "x = 1,", "then continue."])
  }

  @MainActor
  func testRichTextKeepsPricesAndSaysFormulasInWords() {
    let sentence = LessonRichText.typeset(#"So $\frac{1}{4} \times 80 = 20$ **now**"#)

    XCTAssertEqual(
      String(LessonRichText.typeset("It costs $5 and $10.").text.characters),
      "It costs $5\u{00A0}and $10.")
    XCTAssertNil(LessonRichText.typeset("It costs $5 and $10.").spoken)
    XCTAssertEqual(
      String(sentence.text.characters), "So 1\u{2044}4\(gap)×\(gap)80\(gap)=\(gap)20 now")
    XCTAssertEqual(sentence.spoken, "So 1 over 4 × 80 = 20 now")
    XCTAssertEqual(
      LessonRichText.typeset("The speed is $$v =\n  \\sqrt{\\frac{GM}{r}}$$ in orbit.").spoken,
      "The speed is v = square root of GM over r in orbit.")
    XCTAssertEqual(
      String(LessonRichText.typeset("The variable is $$\nx\n$$.").text.characters),
      "The variable is x.")
  }
}
