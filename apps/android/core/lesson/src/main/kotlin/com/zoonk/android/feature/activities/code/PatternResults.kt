package com.zoonk.android.feature.activities.code

import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.ui.code.SPACE_CHARS
import kotlin.math.abs
import kotlin.math.max
import com.zoonk.api.models.ActivityExpectedFormulaTolerance as Tolerance
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaExamplesInner as FormulaExample

/** [value] is null when the formula can't be worked out for this example. */
data class FormulaResult(
    val expected: Double,
    val passes: Boolean,
    val value: Double?,
)

private const val FLOAT_SLACK = 1e-9
private const val RELATIVE_TOLERANCE_SLACK = 1e-9

private fun isClose(
    value: Double,
    expected: Double,
) = abs(value - expected) <= FLOAT_SLACK * max(1.0, abs(expected))

/** Core's `withinTolerance`. */
internal fun withinTolerance(
    expected: Double,
    tolerance: Tolerance,
    value: Double,
): Boolean {
    val allowed = if (tolerance.kind == Tolerance.Kind.ABSOLUTE) tolerance.`value` else tolerance.`value` * abs(expected)
    val distance = abs(value - expected)
    val slack = RELATIVE_TOLERANCE_SLACK * maxOf(abs(expected), abs(value), allowed)
    return distance <= allowed + slack || isClose(value, expected)
}

private fun formulaSource(formula: String): String = formula.jsTrim().removePrefix("=")

internal fun formulaInputNames(examples: List<FormulaExample>): List<String> =
    examples
        .firstOrNull()
        ?.inputs
        .orEmpty()
        .map { it.name }

internal fun shownFormula(
    solution: String,
    spreadsheet: Boolean,
): String {
    val formula = formulaSource(solution)
    return if (spreadsheet) "=$formula" else formula
}

internal fun testFormula(
    formula: String,
    examples: List<FormulaExample>,
    tolerance: Tolerance,
): List<FormulaResult> {
    val source = formulaSource(formula)
    val names = formulaInputNames(examples).toSet()
    return examples.map { example ->
        val value =
            if (source.isEmpty()) {
                null
            } else {
                ActivityExpression.evaluateWritten(
                    source,
                    example.inputs.associate { it.name to it.`value` },
                    names,
                )
            }
        FormulaResult(
            expected = example.output,
            passes = value != null && withinTolerance(example.output, tolerance, value),
            value = value,
        )
    }
}

internal sealed interface FormulaReading {
    data object Readable : FormulaReading

    data object OpenBracket : FormulaReading

    data object Unfinished : FormulaReading

    data class UnknownName(
        val name: String,
    ) : FormulaReading

    data class Unreadable(
        val readUpTo: String,
    ) : FormulaReading
}

private val formulaTrailingSpace = Regex("""[$SPACE_CHARS]+\z""")

internal fun readFormula(
    formula: String,
    names: List<String>,
): FormulaReading {
    val typed = formula.jsTrim()
    val source = typed.removePrefix("=")
    val known = names.toSet()
    return when (val reading = ActivityExpression.readWritten(source, known)) {
        is ActivityExpression.Reading.Readable -> {
            reading.variables.firstOrNull { it !in known }?.let(FormulaReading::UnknownName) ?: FormulaReading.Readable
        }

        is ActivityExpression.Reading.Error -> {
            when {
                reading.position < source.length -> {
                    val sign = typed.length - source.length
                    FormulaReading.Unreadable(typed.take(sign + reading.position).replace(formulaTrailingSpace, ""))
                }

                source.count { it == '(' } > source.count { it == ')' } -> {
                    FormulaReading.OpenBracket
                }

                else -> {
                    FormulaReading.Unfinished
                }
            }
        }
    }
}
