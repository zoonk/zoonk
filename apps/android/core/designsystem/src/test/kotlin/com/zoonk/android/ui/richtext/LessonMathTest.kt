package com.zoonk.android.ui.richtext

import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

private val ENGLISH =
    MathWords(
        squared = "squared",
        cubed = "cubed",
        power = { "to the power of $it" },
        subscript = { "sub $it" },
        fraction = { numerator, denominator -> "$numerator over $denominator" },
        root = { "square root of $it" },
        cubeRoot = { "cube root of $it" },
        nthRoot = { index, radicand -> "${index}th root of $radicand" },
        bar = { "$it bar" },
        dot = { "$it dot" },
        hat = { "$it hat" },
        tilde = { "$it tilde" },
        vector = { "vector $it" },
        boxed = { "$it in a box" },
        cancelled = { "$it crossed out" },
        underlined = { "$it underlined" },
        actuarial = { "$it with a top and right rule" },
        choose = { value, base -> "$value choose $base" },
        above = { value, base -> "$value above $base" },
        below = { value, base -> "$value below $base" },
        overbrace = { "brace above $it" },
        underbrace = { "brace below $it" },
        unknown = "unknown symbol",
        floor = "floor of",
        ceiling = "ceiling of",
        either = "or",
        both = "and",
        xor = "exclusive or",
        therefore = "therefore",
        because = "because",
        arrow = "right arrow",
        modulo = "modulo",
    )

private const val GAP = "\u00A0"

class LessonMathTest {
    private fun math(latex: String) = typesetMath(latex, ENGLISH)

    @Test
    fun marksOnlyTheSignificantDigitAndTheCancelledFactors() {
        val number = math("0.0000000000\\underline{5}3").text
        val digit = number.spanStyles.single { it.item.textDecoration == TextDecoration.Underline }
        assertEquals("5", number.text.substring(digit.start, digit.end))

        val fraction = math("\\frac{\\cancel{2} \\cdot 3}{\\bcancel{2} \\cdot 5}").text
        val marks = fraction.getStringAnnotations(MATH_MARK, 0, fraction.length)
        assertEquals(listOf("cancel", "bcancel"), marks.map { it.item })
        assertEquals(listOf("2", "2"), marks.map { fraction.text.substring(it.start, it.end) })
    }

    @Test
    fun keepsOneBoxAroundAShortEquationWhenItsOperatorSpacesBecomeNonbreaking() {
        val equation = math("\\boxed{x = 5}").text
        val box = equation.getStringAnnotations(MATH_MARK, 0, equation.length).single()
        assertEquals("x$GAP=${GAP}5", equation.text.substring(box.start, box.end).trim())
    }

    @Test
    fun keepsAWordLabelAndItsBaseTogetherBetweenSpokenPhrases() {
        val line =
            buildAnnotatedString {
                append("Given ")
                appendMath(math("x^2"))
                append(", ")
                appendMath(math("\\overset{\\text{a very long label}}{x}"))
                append(", then continue.")
            }
        val parts = splitAtDisplayMath(line)
        assertEquals(listOf("Given x squared,", "a very long label above x,", "then continue."), parts.map { it.spoken ?: it.text.text })
    }

    @Test fun punctuationAfterDisplayMathStaysWithTheFormula() {
        val parts =
            splitAtDisplayMath(
                buildAnnotatedString {
                    append("x = 1, then continue.")
                    addStringAnnotation(DISPLAY, "x = 1", 0, 5)
                },
            )
        assertEquals("x = 1,", parts.first().text.text)
        assertEquals("then continue.", parts.last().text.text)
    }

    @Test
    fun raisesExponentsAndLowersIndicesAndSaysThemInWords() {
        val squared = math("x^2")
        val raised = squared.text.spanStyles.single { (it.item.baselineShift?.multiplier ?: 0f) > 0f }

        assertEquals("x2", squared.text.text)
        assertEquals("2", squared.text.text.substring(raised.start, raised.end))
        assertEquals("x squared", squared.spoken)
        assertEquals("x sub 1 + y sub 1", math("x_1 + y_1").spoken)
        assertEquals("2 to the power of 10", math("2^{10}").spoken)
        assertEquals("90°", math("90^\\circ").spoken)
    }

    @Test
    fun setsFractionsWithASlashAndReadsThemAsOver() {
        val fraction = math("\\dfrac{30}{120} = \\dfrac{1}{4} = 25\\%")

        assertEquals("30\u2044120$GAP=${GAP}1\u20444$GAP=${GAP}25%", fraction.text.text)
        assertEquals("30 over 120 = 1 over 4 = 25%", fraction.spoken)
    }

    @Test
    fun longEquationsCanWrapBeforeOperatorsWithoutSplittingNumbers() {
        val equation = math("12x + 345 - 18x + 237 = 42x + 6")
        assertTrue(equation.text.text.contains("237\u2005=${GAP}42x"))
    }

    @Test
    fun setsALongFractionAtFullSizeSoItsExponentsStayRaised() {
        val formula = math("\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}")

        assertEquals("(\u2212b ±$GAP√(b2$GAP\u2212${GAP}4ac))/(2a)", formula.text.text)

        fun shifted(at: Int) = formula.text.spanStyles.any { it.start <= at && at < it.end && it.item.baselineShift != null }
        val square = formula.text.text.indexOf("b2")
        assertTrue("b sits on the line and its 2 above it", !shifted(square) && shifted(square + 1))
    }

    /** As KaTeX sets the fraction as the script's base, a power after it raises the whole quotient. */
    @Test
    fun aScriptAfterAFractionRaisesTheWholeQuotient() {
        val formula = math("\\frac{x+1}{2}^2")

        assertEquals("((x$GAP+${GAP}1)/2)2", formula.text.text)

        fun shifted(at: Int) = formula.text.spanStyles.any { it.start <= at && at < it.end && it.item.baselineShift != null }
        val last = formula.text.text.lastIndex
        assertTrue("the bracket closes on the line and the 2 sits above it", !shifted(last - 1) && shifted(last))
        assertEquals("(1\u2044" + "4)2", math("\\frac{1}{4}^2").text.text)
    }

    /** KaTeX nests (2³)²; written as 2³² it would read as 2 to the power of 32. */
    @Test
    fun aBracedPowerKeepsItsOwnExponentApartFromTheNextOne() {
        val nested = math("{2^3}^2")
        val shifts =
            nested.text.text.indices.map { at ->
                nested.text.spanStyles.any {
                    it.start <= at && at < it.end &&
                        it.item.baselineShift != null
                }
            }

        assertEquals("(23)2", nested.text.text)
        assertEquals(listOf(false, false, true, false, true), shifts)
        assertEquals("232", math("2^{32}").text.text)
    }

    /** A screen reader keeps (3/2)² and 3/2² apart, as the brackets do on screen. */
    @Test
    fun aSpokenScriptAfterAFractionSquaresTheWholeQuotient() {
        assertEquals("3 over 2, squared", math("\\frac{3}{2}^2").spoken)
        assertEquals("3 over 2 squared", math("\\frac{3}{2^2}").spoken)
        assertEquals("x + 1 over 2, squared", math("{\\frac{x+1}{2}}^2").spoken)
    }

    /** Braces around the fraction don't change its base: KaTeX squares the whole quotient either way. */
    @Test
    fun aBracedFractionKeepsTheWholeQuotientAsItsScriptsBase() {
        assertEquals("((x$GAP+${GAP}1)/2)2", math("{\\frac{x+1}{2}}^2").text.text)
        assertEquals("x2", math("{x}^2").text.text)
    }

    @Test
    fun raisesAPowerInsideAnExponentRelativeToItsBase() {
        val math = math("e^{x^2}")
        val shifts = math.text.spanStyles.mapNotNull { it.item.baselineShift?.multiplier }
        assertEquals("ex2", math.text.text)
        assertTrue(shifts.last() > shifts.first())
    }

    /** In an exponent the fraction is grouped against the exponent's own line, so its sum keeps its brackets. */
    @Test
    fun aSumInAFractionInsideAnExponentKeepsItsBrackets() {
        assertEquals("e(x+1)/2", math("e^{\\frac{x+1}{2}}").text.text)
        assertEquals("e2/(n+1)", math("e^{\\frac{2}{n+1}}").text.text)
    }

    @Test
    fun groupsOnlyTheSumsAndProductsOfALongFraction() {
        assertEquals("distance/time", math("\\frac{\\text{distance}}{\\text{time}}").text.text)
        assertEquals("12000/60", math("\\frac{12000}{60}").text.text)
        assertEquals("12 000/60", math("\\frac{12\\,000}{60}").text.text)
    }

    @Test
    fun keepsAProductsBracketsAndLeavesASinglePowerOrSubscriptBare() {
        assertEquals("8.314/(RT)", math("\\frac{8.314}{RT}").text.text)
        assertEquals("12000/r2", math("\\frac{12000}{r^2}").text.text)
        assertEquals("12000/v0", math("\\frac{12000}{v_0}").text.text)
    }

    @Test
    fun keepsTheBracketsOfSymbolsOrWordsSideBySide() {
        assertEquals("1/(μ0ε0)", math("\\frac{1}{\\mu_0 \\varepsilon_0}").text.text)
        assertEquals("12000/(Δx)", math("\\frac{12000}{\\Delta x}").text.text)
        assertEquals("12000/μ0", math("\\frac{12000}{\\mu_0}").text.text)
        assertEquals("(mass volume)/12000", math("\\frac{\\text{mass}\\,\\text{volume}}{12000}").text.text)
        assertEquals("(mass volume)/12000", math("\\frac{\\text{mass volume}}{12000}").text.text)
        assertEquals("(total distance)/(total time)", math("\\frac{\\text{total distance}}{\\text{total time}}").text.text)
    }

    @Test
    fun readsRootsUnitsAndSymbolsFromTheSeededLessons() {
        assertEquals("v$GAP=$GAP√(GM\u2044r)", math("v = \\sqrt{\\frac{GM}{r}}").text.text)
        assertEquals("v = square root of GM over r", math("v = \\sqrt{\\frac{GM}{r}}").spoken)
        assertEquals("λ$GAP=${GAP}1240\u20441,89", math("\\lambda = \\dfrac{1240}{1{,}89}").text.text)
        assertEquals("λ (nm) = 1240 over E (eV)", math("\\lambda\\ (\\text{nm}) = \\dfrac{1240}{E\\ (\\text{eV})}").spoken)
    }

    @Test
    fun namesARootByItsIndexAndSetsTheIndexRaised() {
        val cubeRoot = math("\\sqrt[3]{8}")
        val raised = cubeRoot.text.spanStyles.single { (it.item.baselineShift?.multiplier ?: 0f) > 0f }

        assertEquals("3√8", cubeRoot.text.text)
        assertEquals("3", cubeRoot.text.text.substring(raised.start, raised.end))
        assertEquals("cube root of 8", cubeRoot.spoken)
        assertEquals("4th root of 16", math("\\sqrt[4]{16}").spoken)
        assertEquals("square root of 9", math("\\sqrt[2]{9}").spoken)
        assertEquals("cube root of 8", math("\\sqrt\t[3]{8}").spoken)
    }

    @Test
    fun acceptsOverEscapedCommandsAsMainDoes() {
        assertEquals(math("a \\rightarrow b").text.text, math("a \\\\rightarrow b").text.text)
    }

    @Test
    fun keepsFormulaSymbolsAndTheirReadingAcrossPlayers() {
        val fixtures = File(requireNotNull(System.getProperty("zoonk.mathRendering"))).readText()
        Json.parseToJsonElement(fixtures).jsonArray.forEach { item ->
            fun value(key: String) =
                item.jsonObject
                    .getValue(key)
                    .jsonPrimitive.content
            val latex = value("latex")
            val result = math(latex)
            assertEquals(latex, value("symbols"), result.text.text.filterNot(Char::isWhitespace))
            assertEquals(latex, value("spoken"), result.spoken)
        }
    }
}
