package com.zoonk.android.feature.activities.code

import com.zoonk.android.ui.code.SPACE_CHARS
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeRunnerFieldsMistakesInner as CodeRunnerMistake

private val TRAILING_LINE_SPACE = Regex("""[\t ]+(?=[\n\r  ]|\z)""")
private val EDGE_SPACE = Regex("""^[$SPACE_CHARS]+|[$SPACE_CHARS]+\z""")

/** Core's `normalizeProgramOutput`: no spaces at line ends, nor blank lines around the output. */
internal fun normalizeProgramOutput(output: String): String = output.replace(TRAILING_LINE_SPACE, "").jsTrim()

/** JavaScript's `trim`, whose whitespace isn't Kotlin's. */
internal fun String.jsTrim(): String = replace(EDGE_SPACE, "")

internal fun sameOutput(
    first: String,
    second: String,
): Boolean = normalizeProgramOutput(first) == normalizeProgramOutput(second)

internal fun String.withoutLastLineEnding(): String =
    when {
        endsWith("\r\n") -> dropLast(2)
        endsWith('\n') || endsWith('\r') -> dropLast(1)
        else -> this
    }

internal data class OutputDifference(
    val actual: IntRange?,
    val expected: IntRange?,
)

private data class OutputRow(
    val text: String,
    val offset: Int,
) {
    fun range(
        start: Int,
        end: Int,
    ): IntRange? = if (end > start) offset + start until offset + end else null
}

private val OUTPUT_LINE_END = Regex("\r\n|[\r\n]")

private fun comparableOutputRows(output: String): List<OutputRow> {
    val text = output.jsTrim()
    if (text.isEmpty()) return emptyList()
    val offset = output.indexOf(text)

    return buildList {
        var start = 0
        for (end in OUTPUT_LINE_END.findAll(text)) {
            add(OutputRow(text.substring(start, end.range.first).trimEnd(' ', '\t'), offset + start))
            start = end.range.last + 1
        }
        add(OutputRow(text.substring(start), offset + start))
    }
}

internal fun firstOutputDifference(
    output: String,
    expected: String,
): OutputDifference? {
    val actualRows = comparableOutputRows(output)
    if (actualRows.isEmpty()) return null
    val expectedRows = comparableOutputRows(expected)
    val row =
        (0 until maxOf(actualRows.size, expectedRows.size)).firstOrNull {
            actualRows.getOrNull(it)?.text != expectedRows.getOrNull(it)?.text
        } ?: return null
    val actual = actualRows.getOrNull(row) ?: OutputRow("", 0)
    val target = expectedRows.getOrNull(row) ?: OutputRow("", 0)
    var start = 0
    while (start < minOf(actual.text.length, target.text.length)) {
        val point = actual.text.codePointAt(start)
        if (point != target.text.codePointAt(start)) break
        start += Character.charCount(point)
    }
    var actualEnd = actual.text.length
    var targetEnd = target.text.length
    while (actualEnd > start && targetEnd > start) {
        val point = actual.text.codePointBefore(actualEnd)
        if (point != target.text.codePointBefore(targetEnd)) break
        val size = Character.charCount(point)
        actualEnd -= size
        targetEnd -= size
    }

    return OutputDifference(actual.range(start, actualEnd), target.range(start, targetEnd))
}

internal fun hasPythonPunctuationHint(message: String): Boolean = PYTHON_PUNCTUATION_ERRORS.any(message::startsWith)

private val PYTHON_PUNCTUATION_ERRORS =
    listOf(
        "SyntaxError: invalid syntax. Perhaps you forgot a comma?",
        "SyntaxError: unterminated string literal",
        "SyntaxError: '(' was never closed",
        "SyntaxError: expected ':'",
    )

internal fun mistakeFor(
    output: String,
    mistakes: List<CodeRunnerMistake>,
): CodeRunnerMistake? = mistakes.firstOrNull { sameOutput(it.output, output) }

/** [edits] by line number, from 1. */
internal fun programWithEdits(
    starterCode: String,
    edits: Map<Int, String>,
): String =
    starterCode
        .split("\n")
        .mapIndexed { index, line -> edits[index + 1] ?: line }
        .joinToString("\n")
