package com.zoonk.android.feature.activities.code

import com.zoonk.android.ui.code.SPACE_CHARS
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import java.util.Locale
import com.zoonk.api.models.ActivityExpectedRowsRowsInnerInner as ExpectedCell
import com.zoonk.api.models.LessonStepAnswerActivityAnswerRowsRowsInnerInner as AnswerCell
import com.zoonk.api.models.PlayableLibraryStepActivityContentSqlPlaygroundFieldsExpectedRowsInnerInner as TableCell

typealias SqlRows = List<List<JsonPrimitive>>

internal fun TableCell?.primitive(): JsonPrimitive =
    when (this) {
        null -> JsonNull
        is TableCell.StringValue -> JsonPrimitive(value)
        is TableCell.DoubleValue -> JsonPrimitive(value)
    }

internal fun ExpectedCell?.primitive(): JsonPrimitive =
    when (this) {
        null -> JsonNull
        is ExpectedCell.StringValue -> JsonPrimitive(value)
        is ExpectedCell.DoubleValue -> JsonPrimitive(value)
    }

internal fun AnswerCell?.primitive(): JsonPrimitive =
    when (this) {
        null -> JsonNull
        is AnswerCell.StringValue -> JsonPrimitive(value)
        is AnswerCell.DoubleValue -> JsonPrimitive(value)
    }

internal fun JsonPrimitive.answerCell(): AnswerCell? =
    when {
        this is JsonNull -> null
        isString -> AnswerCell.StringValue(content)
        else -> doubleOrNull?.let(AnswerCell::DoubleValue) ?: AnswerCell.StringValue(content)
    }

/** A cell as `JSON.stringify` tells cells apart: 203 and 203.0 are the same number. */
private fun JsonPrimitive.key(): Any? =
    when {
        this is JsonNull -> null
        isString -> content
        else -> doubleOrNull?.let { if (it == 0.0) 0.0 else it } ?: content
    }

private fun SqlRows.keys() = map { row -> row.map { it.key() } }

data class RowMatch(
    val actualMatched: List<Boolean>,
    val expectedFound: List<Boolean>,
)

/** Main's `compareRows`: which rows of each side the other has, by position when order matters, else each expected row once. */
internal fun compareRows(
    actual: SqlRows,
    expected: SqlRows,
    orderMatters: Boolean,
): RowMatch {
    val (actualKeys, expectedKeys) = actual.keys() to expected.keys()
    if (orderMatters) {
        return RowMatch(
            actualMatched = actualKeys.mapIndexed { index, row -> row == expectedKeys.getOrNull(index) },
            expectedFound = expectedKeys.mapIndexed { index, row -> row == actualKeys.getOrNull(index) },
        )
    }
    val remaining = expectedKeys.withIndex().groupBy({ it.value }, { it.index }).mapValues { ArrayDeque(it.value) }
    val expectedFound = MutableList(expectedKeys.size) { false }
    val actualMatched =
        actualKeys.map { row ->
            val index = remaining[row]?.removeFirstOrNull()
            index?.let { expectedFound[it] = true }
            index != null
        }
    return RowMatch(actualMatched, expectedFound)
}

/** Core's `columnsByName`: headings in lowercase, each with its own cells. Columns that share a heading keep the order they came in. */
internal fun QueryResult.columnsByName(): QueryResult {
    val sorted = columns.map(String::lowercase).withIndex().sortedBy { it.value }
    return QueryResult(sorted.map { it.value }, rows.map { row -> sorted.map { row.getOrElse(it.index) { JsonNull } } })
}

/** Core's `gradeRows`, to show the reference query only once it returns the expected rows here too. */
internal fun returnsRows(
    result: QueryResult,
    columns: List<String>,
    rows: SqlRows,
    orderMatters: Boolean,
): Boolean {
    val (actual, target) = result.columnsByName() to QueryResult(columns, rows).columnsByName()
    val (actualKeys, expectedKeys) = actual.rows.keys() to target.rows.keys()
    val sameRows =
        if (orderMatters) {
            actualKeys == expectedKeys
        } else {
            actualKeys.groupingBy { it }.eachCount() == expectedKeys.groupingBy { it }.eachCount()
        }
    return actual.columns == target.columns && sameRows
}

/** Which rows each side has, wherever they sit: the label says when order counts. Null when their columns differ. */
internal fun matchRows(
    result: QueryResult,
    columns: List<String>,
    rows: SqlRows,
): RowMatch? {
    val (actual, target) = result.columnsByName() to QueryResult(columns, rows).columnsByName()
    return if (actual.columns == target.columns) compareRows(actual.rows, target.rows, orderMatters = false) else null
}

/** Every query needs these, so they're always there. */
private val FIRST_WORDS = listOf("SELECT", "FROM")

private val OTHER_WORDS = listOf("WHERE", "AND", "OR", "ORDER BY", "DESC", "GROUP BY", "COUNT(*)")

/** Main's `sqlSnippets`: the words this query takes, then each table and its columns, each label once. */
internal fun sqlSnippets(
    solution: String,
    tables: List<SqlTable>,
): List<CodeSnippet> {
    val query = " ${solution.uppercase(Locale.ROOT).split(Regex("[$SPACE_CHARS]+")).joinToString(" ")} "
    val words = FIRST_WORDS + OTHER_WORDS.filter { " $it" in query }
    val names = tables.flatMap { table -> listOf(table.name) + table.columns.map { it.name } }
    return (words + names).distinct().map { CodeSnippet(it, it, "$it ") }
}
