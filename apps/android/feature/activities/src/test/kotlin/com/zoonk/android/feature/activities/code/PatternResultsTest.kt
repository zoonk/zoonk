package com.zoonk.android.feature.activities.code

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import com.zoonk.api.models.ActivityExpectedFormulaTolerance as Tolerance
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaExamplesInner as Example
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaExamplesInnerInputsInner as Input

class PatternResultsTest {
    private val examples =
        listOf(
            Example(listOf(Input("A1", 100.0), Input("B1", 0.2)), output = 120.0),
            Example(listOf(Input("A1", 50.0), Input("B1", 0.1)), output = 55.0),
        )

    private fun absolute(value: Double) = Tolerance(Tolerance.Kind.ABSOLUTE, value)

    @Test
    fun givesEachExamplesValueAndWhetherItsWithinTolerance() {
        assertEquals(
            listOf(FormulaResult(120.0, passes = true, value = 120.0), FormulaResult(55.0, passes = true, value = 55.00000000000001)),
            testFormula("=A1*(1+B1)", examples, absolute(0.01)),
        )
        assertEquals(
            listOf(FormulaResult(120.0, passes = false, value = 100.2), FormulaResult(55.0, passes = false, value = 50.1)),
            testFormula("A1+B1", examples, absolute(0.01)),
        )
    }

    @Test
    fun hasNoValueWhileTheFormulaIsEmptyOrUnfinished() {
        assertEquals(FormulaResult(120.0, passes = false, value = null), testFormula("", examples, absolute(0.0))[0])
        assertNull(testFormula("A1*(", examples, absolute(0.0))[0].value)
    }

    @Test
    fun gradesAlgebraAndSpreadsheetNotation() {
        val algebra = listOf(Example(listOf(Input("p", 3.0)), 25.0), Example(listOf(Input("p", 8.0)), 50.0))
        val expected = listOf(FormulaResult(25.0, true, 25.0), FormulaResult(50.0, true, 50.0))
        for (formula in listOf("5(p + 2)", "5p + 10", "5 × (p + 2)", "5*(p + 2)")) {
            assertEquals(formula, expected, testFormula(formula, algebra, absolute(0.0)))
        }
        assertEquals(testFormula("=A1*(1+B1)", examples, absolute(0.01)), testFormula("=a1*(1+b1)", examples, absolute(0.01)))
        assertEquals(listOf(null, null), testFormula("=A1(1+B1)", examples, absolute(0.01)).map(FormulaResult::value))
    }

    @Test
    fun readsEveryExampleUsingTheFirstExamplesNames() {
        val mixed =
            listOf(
                Example(listOf(Input("a", 2.0), Input("b", 3.0)), 6.0),
                Example(listOf(Input("ab", 17.0)), 17.0),
            )
        assertEquals(
            listOf(FormulaResult(6.0, true, 6.0), FormulaResult(17.0, false, null)),
            testFormula("ab", mixed, absolute(0.0)),
        )
    }

    @Test
    fun showsOneEqualsSignForSpreadsheetSolutions() {
        assertEquals("=A1*(1+B1)", shownFormula("A1*(1+B1)", spreadsheet = true))
        assertEquals("5(p + 2)", shownFormula("5(p + 2)", spreadsheet = false))
        assertEquals("=A1*0.15", shownFormula("=A1*0.15", spreadsheet = true))
    }

    @Test
    fun readsFormulasAndExplainsWhereReadingStopped() {
        val cases =
            listOf(
                Triple("5(p + 2)", listOf("p"), FormulaReading.Readable),
                Triple("=A1*(1+B1)", listOf("A1", "B1"), FormulaReading.Readable),
                Triple("=A1(1+B1)", listOf("A1", "B1"), FormulaReading.Unreadable("=A1")),
                Triple("=A1(", listOf("A1", "B1"), FormulaReading.Unreadable("=A1")),
                Triple("  =A1*(1+B1))  ", listOf("A1", "B1"), FormulaReading.Unreadable("=A1*(1+B1)")),
                Triple("=A1B1", listOf("A1", "B1"), FormulaReading.UnknownName("A1B1")),
                Triple("=A1(1+rate)", listOf("A1", "rate"), FormulaReading.Readable),
                Triple("5(x + 2)", listOf("p"), FormulaReading.UnknownName("x")),
                Triple("y + x", listOf("p"), FormulaReading.UnknownName("x")),
                Triple("5(p + 2", listOf("p"), FormulaReading.OpenBracket),
                Triple("5(p + 2))", listOf("p"), FormulaReading.Unreadable("5(p + 2)")),
                Triple("5 3", listOf("p"), FormulaReading.Unreadable("5")),
                Triple("(5)3", listOf("p"), FormulaReading.Unreadable("(5)")),
                Triple("5 + $", listOf("p"), FormulaReading.Unreadable("5 +")),
                Triple("$5", listOf("p"), FormulaReading.Unreadable("")),
                Triple("5 +", listOf("p"), FormulaReading.Unfinished),
                Triple("=", listOf("p"), FormulaReading.Unfinished),
                Triple("p/(p - 3)", listOf("p"), FormulaReading.Readable),
            )
        for ((formula, names, expected) in cases) {
            assertEquals(formula, expected, readFormula(formula, names))
        }
        assertEquals(
            FormulaResult(25.0, false, null),
            testFormula("p/(p - 3)", listOf(Example(listOf(Input("p", 3.0)), 25.0)), absolute(0.0)).single(),
        )
    }

    @Test
    fun allowsCoresAbsoluteAndRelativeTolerance() {
        val relative = { value: Double -> Tolerance(Tolerance.Kind.RELATIVE, value) }

        assertEquals(
            listOf(true, false, true, true),
            listOf(
                withinTolerance(100.0, relative(0.05), 104.9),
                withinTolerance(100.0, relative(0.05), 105.1),
                withinTolerance(0.3, absolute(0.0), 0.1 + 0.2),
                withinTolerance(-200.0, relative(0.1), -219.9),
            ),
        )
    }
}
