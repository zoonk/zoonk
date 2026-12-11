package com.zoonk.android.feature.activities.code

import com.zoonk.android.ui.code.SPACE_CHARS
import kotlinx.serialization.Serializable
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

/** What a run ran: the code and the lines it read. */
@Serializable
data class RunSource(
    val code: String,
    val input: List<String> = emptyList(),
)

/** A run counts only for the code and input it ran, so either one changing makes it stale. */
internal fun runKey(source: RunSource): String = sandboxJson.encodeToString(RunSource.serializer(), source)

/** Core's `MAX_INPUT_LINES` and `MAX_INPUT_LINE_LENGTH`: the most input a run may send. */
internal const val MAX_INPUT_LINES = 100
internal const val MAX_INPUT_LINE_LENGTH = 1000

/**
 * The input field holds one line per row, cut to what a run may send, so an activity that reads nothing has no lines at
 * all. Blank rows at the end, such as a Return pressed after the last line, leave the activity's own lines.
 */
internal fun inputLines(
    text: String,
    activityInput: List<String>,
): List<String> {
    if (activityInput.isEmpty()) return activityInput
    val lines = text.split("\n").take(MAX_INPUT_LINES).map { it.take(MAX_INPUT_LINE_LENGTH) }
    return if (lines.dropLastWhile(String::isEmpty) == activityInput.dropLastWhile(String::isEmpty)) activityInput else lines
}

private const val WORD = "A-Za-z0-9_"

/** Core's `READ_CALLS`, with JavaScript's ASCII `\w` and Unicode `\s` spelled out, since ICU's differ on a device. */
private val READ_CALLS =
    mapOf(
        "javascript" to Regex("""(?<![$WORD$.])prompt[$SPACE_CHARS]*\("""),
        "python" to Regex("""(?<![$WORD.])input[$SPACE_CHARS]*\("""),
    )

/** Core's `STRINGS` and `COMMENTS`: a read call written in a string or a comment reads nothing. */
private val STRINGS = Regex(""""(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`""")
private val COMMENTS = mapOf("javascript" to Regex("//.*"), "python" to Regex("#.*"))

/**
 * Core's `inputReadByStep`: how many input lines the program has read once each trace step's line has run, one per
 * `input(` (Python) or `prompt(` (JavaScript) call on it outside its strings and comments, and none past the last of
 * the `available` lines. The checker holds every trace to it.
 */
internal fun inputReadByStep(
    code: String,
    language: String,
    lines: List<Long>,
    available: Int,
): List<Int> {
    val calls = READ_CALLS[language] ?: return lines.map { 0 }
    val source = code.split("\n")
    return lines
        .map { line ->
            val text = source.getOrNull(line.toInt() - 1)?.replace(STRINGS, "\"\"") ?: ""
            calls.findAll(COMMENTS[language]?.replace(text, "") ?: text).count()
        }.runningReduce(Int::plus)
        .map { it.coerceAtMost(available) }
}
