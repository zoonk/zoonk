package com.zoonk.android.feature.activities

import org.junit.Assert.assertEquals
import org.junit.Test

/** Expected values are what core's `evaluateFormula` returns for the same source. */
class ActivityExpressionTest {
    private val cases: List<Triple<String, Map<String, Double>, Double?>> =
        listOf(
            Triple("1000000 / 86400", emptyMap(), 11.574074074074074),
            Triple("2 ^ 3 ^ 2", emptyMap(), 512.0),
            Triple("-2 ^ 2", emptyMap(), -4.0),
            Triple("round(2.5)", emptyMap(), 3.0),
            Triple("round(-2.5)", emptyMap(), -2.0),
            Triple("round(3.14159, 2)", emptyMap(), 3.14),
            Triple("round(1.005, 2)", emptyMap(), 1.0),
            Triple("round(0.49999999999999994)", emptyMap(), 0.0),
            Triple("round(2, 1.5)", emptyMap(), null),
            Triple("sqrt(16) + abs(-2) * pi", emptyMap(), 10.283185307179586),
            Triple("x * 2", mapOf("x" to 3.0), 6.0),
            Triple("LOG10(1000)", emptyMap(), 3.0),
            Triple("log(e)", emptyMap(), 1.0),
            Triple("max(1, 7, 3) - min(4, 2)", emptyMap(), 5.0),
            Triple("2e3 + .5", emptyMap(), 2000.5),
            Triple("1.", emptyMap(), 1.0),
            Triple("deg(pi)", emptyMap(), 180.0),
            Triple("+-+3", emptyMap(), -3.0),
            Triple("2 * (3 + 4) ^ 2 / 7", emptyMap(), 14.0),
            Triple("cbrt(-27) + sign(-4)", emptyMap(), -4.0),
            Triple("sin(pi)", emptyMap(), 0.0),
            Triple("-sin(pi)", emptyMap(), 0.0),
            Triple("sin(pi) / -2", emptyMap(), 0.0),
            Triple("(0.1 + 0.2) - 0.3", emptyMap(), 0.0),
            Triple("1000000000001 - 1000000000000", emptyMap(), 1.0),
            Triple("1e308 * 10 - 1", emptyMap(), null),
            Triple("((0.1 + 0.2) - 0.3) * 1000", emptyMap(), 0.0),
            Triple("(1 / sqrt(1 - (v / c)^2) - 1) * m * c^2", mapOf("c" to 3e8, "m" to 1.0, "v" to 20.0), 199.84014443252818),
            Triple("speed^2 * sin(rad(2 * angle)) / 9.81", mapOf("angle" to 90.0, "speed" to 20.0), 0.0),
            Triple("1 + 1e-10 - 1", emptyMap(), 1.000000082740371e-10),
            Triple("1 / 0", emptyMap(), null),
            Triple("sqrt(-1)", emptyMap(), null),
            Triple("sqrt 4", emptyMap(), null),
            Triple("sin", emptyMap(), null),
            Triple("y + 1", emptyMap(), null),
            Triple("Pi", emptyMap(), null),
            Triple("alert(1)", emptyMap(), null),
            Triple("(1 + 2", emptyMap(), null),
            Triple("max()", emptyMap(), null),
            Triple("1 2", emptyMap(), null),
        )

    @Test
    fun evaluatesWrittenMath() {
        val p = mapOf("p" to 3.0)
        val written =
            listOf(
                Triple("5(p + 2)", p, 25.0),
                Triple("5 (p + 2)", p, 25.0),
                Triple("5p", p, 15.0),
                Triple("5×(p+2)", p, 25.0),
                Triple("5·(p+2)", p, 25.0),
                Triple("5⋅(p+2)", p, 25.0),
                Triple("10 ÷ 4 − 1", emptyMap(), 1.5),
                Triple("p(p + 2)", p, 15.0),
                Triple("(p + 2)(p - 1)", p, 10.0),
                Triple("(p + 2)p", p, 15.0),
                Triple("2lw", mapOf("l" to 3.0, "w" to 4.0), 24.0),
                Triple("2x^2y", mapOf("x" to 3.0, "y" to 2.0), 36.0),
                Triple("3x²", mapOf("x" to 2.0), 12.0),
                Triple("x³", mapOf("x" to 2.0), 8.0),
                Triple("πr²", mapOf("r" to 1.0), Math.PI),
                Triple("2 pi r", mapOf("r" to 1.0), 2 * Math.PI),
                Triple("5*(p+2)", p, 25.0),
                Triple("2sqrt(p + 6)", p, 6.0),
                Triple("pq", mapOf("pq" to 5.0, "p" to 1.0, "q" to 2.0), 5.0),
            )
        for ((source, variables, expected) in written) {
            assertEquals(source, expected, checkNotNull(ActivityExpression.evaluateWritten(source, variables)), 1e-12)
        }
    }

    @Test
    fun readsSpreadsheetFormulasWithExplicitProductsAndCaseInsensitiveCells() {
        val cells = mapOf("A1" to 100.0, "B1" to 0.2)
        assertEquals(120.0, checkNotNull(ActivityExpression.evaluateWritten("a1*(1+b1)", cells)), 1e-12)
        for (formula in listOf("A1(1+B1)", "2A1", "A1×B1", "A1·B1", "A1⋅B1", "A1÷B1", "A1−B1", "π*A1", "A1²", "A1B1")) {
            assertEquals(formula, null, ActivityExpression.evaluateWritten(formula, cells))
        }
    }

    @Test
    fun prefersDeclaredNamesOverScientificNotation() {
        assertEquals(11.0, ActivityExpression.evaluateWritten("2E+3", mapOf("E" to 4.0)))
        assertEquals(2000.0, ActivityExpression.evaluateWritten("2e3", mapOf("E" to 4.0)))
        assertEquals(2 * Math.E + 3, ActivityExpression.evaluateWritten("2e+3", mapOf("e" to 4.0)))
        assertEquals(2000.0, ActivityExpression.evaluateWritten("2E3", mapOf("e" to 4.0)))
    }

    @Test
    fun readsConsecutiveSuperscriptDigitsAsOneExponent() {
        assertEquals(8388608.0, ActivityExpression.evaluateWritten("p²³", mapOf("p" to 2.0)))
    }

    @Test
    fun readsSuperscriptDigitsFromZeroToNine() {
        for ((exponent, digit) in "⁰¹²³⁴⁵⁶⁷⁸⁹".withIndex()) {
            assertEquals("x$digit", (1 shl exponent).toDouble(), ActivityExpression.evaluateWritten("x$digit", mapOf("x" to 2.0)))
        }
    }

    @Test
    fun rejectsAmbiguousNamesAndNumbersWithoutAnOperator() {
        val cases =
            listOf(
                "5 3" to emptyMap(),
                "(5)3" to emptyMap(),
                "5x" to mapOf("p" to 3.0),
                "sin x" to mapOf("x" to 1.0),
                "abc" to mapOf("a" to 1.0, "ab" to 5.0, "bc" to 3.0, "c" to 2.0),
                "AB" to mapOf("ab" to 1.0, "Ab" to 2.0),
                "a".repeat(250) to mapOf("a" to 1.0, "aa" to 1.0),
            )
        for ((source, variables) in cases) {
            assertEquals(source, null, ActivityExpression.evaluateWritten(source, variables))
        }
    }

    @Test
    fun keepsCodeStyleReadingStrict() {
        assertEquals(null, ActivityExpression.evaluate("2020 (3 + 4)"))
        assertEquals(null, ActivityExpression.evaluate("5×2"))
        assertEquals(null, ActivityExpression.evaluate("5p", mapOf("p" to 3.0)))
        assertEquals(null, ActivityExpression.evaluate("x⁴", mapOf("x" to 2.0)))
        assertEquals(null, ActivityExpression.evaluate("p²³", mapOf("p" to 2.0)))
        assertEquals(2000.0, ActivityExpression.evaluate("2E+3", mapOf("E" to 4.0)))
    }

    @Test
    fun keepsTheTrigOfAHugeAngle() {
        assertEquals(1.0, ActivityExpression.evaluate("sin(1e16)^2 + cos(1e16)^2")!!, 1e-12)
    }

    @Test
    fun evaluatesFormulasAsCoreDoes() {
        assertEquals(cases.map { it.third }, cases.map { (source, variables) -> ActivityExpression.evaluate(source, variables) })
    }
}
