package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.interaction
import com.zoonk.android.feature.activities.jsonSaver
import com.zoonk.android.feature.activities.rememberWorkText
import com.zoonk.android.ui.code.CodeListing
import com.zoonk.android.ui.code.rememberCodeScanner
import com.zoonk.android.ui.components.arrowKeyScroll
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.fractionDigitsFor
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ActivityExpectedAnswer
import com.zoonk.api.models.ActivityExpectedRows
import com.zoonk.api.models.ActivityHintRequestWork
import com.zoonk.api.models.ActivityHintRequestWorkSql
import com.zoonk.api.models.ActivityHintRequestWorkSqlRun
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import java.math.RoundingMode
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSqlPlaygroundValue as SqlPlaygroundContent
import com.zoonk.api.models.TutorActivitySqlPlaygroundFields as SqlFields

val sqlPlaygroundRenderer =
    ActivityRenderer(
        practice = PracticeTool(sandbox = true),
        badge = { null },
        canvas = { SqlPlaygroundActivity(it) },
        showsData = { true },
        explain = ActivityExplain { SqlPlaygroundExplain(it) },
    )

/** SQL's own word, never translated. */
private const val NULL_TEXT = "NULL"

private const val OPEN_ROW_LIMIT = 6

private enum class RowState { Plain, Extra, Missing }

private val RunSaver = jsonSaver(sandboxJson, QueryRun.serializer())

@Composable
private fun SqlPlaygroundActivity(props: ActivityProps) {
    val fields = (props.content as SqlPlaygroundContent).value.fields
    if (props.preview) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { fields.tables.forEach { SqlTableViewer(it) } }
        return
    }
    val sandbox = LocalCodeSandbox.current
    val runtime = rememberSandboxRuntime(sandbox, SandboxLanguage.Sql)
    val editorRun = rememberEditorRun()
    val scope = rememberCoroutineScope()
    val onAnswerChange by rememberUpdatedState(props.onAnswerChange)
    val onComplete by rememberUpdatedState(props.onComplete)
    val isLocked by rememberUpdatedState(props.isLocked)
    val focus = remember { FocusRequester() }
    val opensToAnswer = rememberSaveable { !props.isChecked }
    val query = rememberWorkText("query", if (props.isExploring) fields.solution else props.answer.query.orEmpty())
    val solutionQuery = rememberTextFieldState(fields.solution)
    var run by rememberSaveable(stateSaver = RunSaver) { mutableStateOf<QueryRun?>(props.answer.rows?.let(QueryRun::Done)) }
    val expected = (props.expected.interaction as? ActivityExpectedAnswer.ActivityExpectedRowsValue)?.value
    val result = (run as? QueryRun.Done)?.result
    val revealed = props.answer.isRevealed
    var toggled by rememberSaveable { mutableStateOf(false) }
    val showsSolution = props.isChecked && revealed != toggled
    val hints =
        rememberSandboxHints(
            props.stepId,
            ExerciseTemplate.SqlPlayground,
            props.isExploring,
            props.isChecked,
            props.isCorrect,
            editorRun.isRunning,
        )
    val practice by rememberUpdatedState(LocalPracticeHelp.current)
    val currentHints by rememberUpdatedState(hints)

    fun settle(current: Boolean) {
        val rows = (run as? QueryRun.Done)?.result
        val ran = editorRun.shownCode
        onAnswerChange(if (current && ran != null && rows != null) rowsAnswer(rows, ran) else null)
    }

    fun runQuery() {
        if (isLocked ||
            query.text
                .toString()
                .jsTrim()
                .isEmpty()
        ) {
            return
        }
        if (!editorRun.start()) return
        currentHints?.change(null, edited = false)
        val text = query.text.toString()
        scope.launch {
            val next = sandbox.runQuery(text, fields.tables)
            editorRun.finish()
            if (isLocked) return@launch
            if (text == query.text.toString()) {
                val target = fields.expected
                val matched =
                    practice != null && next is QueryRun.Done &&
                        returnsRows(next.result, target.columns, target.rows.map { row -> row.map { it.primitive() } }, target.orderMatters)
                if (!matched) {
                    practice?.progress?.invoke(0, true)
                    currentHints?.finish(error = next !is QueryRun.Done, matches = emptySet())
                }
            }
            run = next
            settle(editorRun.showResult(text, query.text.toString()))
        }
    }

    fun reset() {
        if (isLocked || editorRun.isRunning) return
        currentHints?.change(null, reset = true)
        query.clearText()
        run = null
        editorRun.clearResult()
        onAnswerChange(null)
    }

    fun work(): ActivityHintRequestWork {
        val shown =
            run?.takeUnless { editorRun.isStale }?.let { last ->
                val done = (last as? QueryRun.Done)?.result
                ActivityHintRequestWorkSqlRun(
                    columns = done?.columns.orEmpty().take(MAX_HINT_COLUMNS),
                    error = if (done == null) last.problem().take(MAX_HINT_ERROR) else null,
                    rows =
                        done
                            ?.rows
                            .orEmpty()
                            .take(MAX_HINT_ROWS)
                            .map { row -> row.take(MAX_HINT_COLUMNS).map { it.answerCell() } },
                )
            }
        return ActivityHintRequestWork.ActivityHintRequestWorkSqlValue(
            ActivityHintRequestWorkSql(ActivityHintRequestWorkSql.Kind.SQL, query.text.toString(), shown),
        )
    }

    LaunchedEffect(query) {
        snapshotFlow { query.text.toString() }.drop(1).collect { text ->
            if (!isLocked) {
                currentHints?.change(null)
                settle(editorRun.edit(text))
            }
        }
    }

    ActivityCanvas {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { fields.tables.forEach { SqlTableViewer(it) } }

        if (opensToAnswer || query.text.isNotEmpty() || revealed) {
            val controls = remember { BringIntoViewRequester() }
            var editing by remember { mutableStateOf(false) }
            val ime = WindowInsets.ime
            val density = LocalDensity.current
            LaunchedEffect(editing, ime, density) {
                if (editing) {
                    snapshotFlow { ime.getBottom(density) }.collect { height ->
                        if (height > 0) controls.bringIntoView()
                    }
                }
            }
            Column(Modifier.bringIntoViewRequester(controls), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val label = stringResource(R.string.activities_code_query)
                Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
                CodeEditor(
                    modifier = Modifier.onFocusChanged { editing = it.hasFocus },
                    state = if (showsSolution) solutionQuery else query,
                    scanner = rememberCodeScanner(SandboxLanguage.Sql.id),
                    label = label,
                    placeholder = "SELECT",
                    focusRequester = focus,
                    onSubmit = ::runQuery,
                    readOnly = props.isLocked || props.isChecked,
                )
                SnippetBar(
                    snippets = sqlSnippets(fields.tables),
                    label = stringResource(R.string.activities_code_sql_words),
                    enabled = !props.isLocked && !props.isChecked,
                ) { snippet ->
                    query.insertSnippet(snippet)
                    focus.requestFocus()
                }
                SandboxRunBar(
                    isExploring = props.isExploring,
                    isLocked = props.isLocked || props.isChecked,
                    canRun =
                        query.text
                            .toString()
                            .jsTrim()
                            .isNotEmpty(),
                    hasRun = run != null,
                    isRunning = editorRun.isRunning,
                    onRun = ::runQuery,
                    onReset = if (query.text.isNotEmpty() || run != null) ::reset else null,
                    onRetry = if (runtime.status == SandboxRuntimeStatus.Failed) runtime::retry else null,
                    hint =
                        hints?.let { model ->
                            {
                                HintButton(
                                    model,
                                    isChecked = props.isChecked,
                                    isRunning = editorRun.isRunning,
                                    onHint = { model.ask(work()) },
                                    onSolution = { onComplete(revealedAnswer()) },
                                )
                            }
                        },
                    solution =
                        if (hints != null || revealed) {
                            SolutionSwap(available = props.isChecked && props.isCorrect == false, showsSolution) { toggled = !toggled }
                        } else {
                            null
                        },
                )
            }
        }

        HintNote(hints, runHint = null, isChecked = props.isChecked, navigator = props.navigator)

        if (showsSolution) {
            if (result != null && expected != null) ExpectedSqlResult(expected)
        } else {
            // What a run did, under Run, where its result appears.
            val status = runStatus(editorRun.isRunning, runtime.status.runPhase())
            val failure = run.takeUnless { it is QueryRun.Done || editorRun.isStale }
            when {
                runtime.status == SandboxRuntimeStatus.Failed -> {
                    val problem = runtimeFailed(SandboxLanguage.Sql.displayName)
                    RunFailure(AnnotatedString(problem.text), mine = problem.mine)
                }

                status != null && result == null -> {
                    ActivityCanvasLabel(status, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                }

                failure != null && status == null -> {
                    QueryFailure(failure)
                }
            }

            if (result != null) {
                SqlResult(
                    result,
                    expected.takeIf { props.isChecked && !revealed },
                    editorRun.isStale,
                    status,
                )
            }
        }
    }
}

/** The hint request's caps on a query's run (core's `activity-hint-contract`). */
private const val MAX_HINT_ROWS = 200
private const val MAX_HINT_COLUMNS = 50
private const val MAX_HINT_ERROR = 2000

/** Main's `queryWork` error: the engine's own message, or why the query didn't run, by its name. */
private fun QueryRun.problem(): String =
    when (this) {
        is QueryRun.Error -> message
        QueryRun.Timeout -> "timeout"
        QueryRun.TooManyRows -> "tooManyRows"
        QueryRun.TooWide -> "tooWide"
        else -> "unavailable"
    }

/** Main's `ExpectedSqlResult`: the rows the query had to return, the ones the learner's missed marked when [found] says. */
@Composable
private fun ExpectedSqlResult(
    expected: ActivityExpectedRows,
    found: List<Boolean>? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        val inOrder = stringResource(R.string.activities_code_expected_result_in_order)
        ActivityCanvasLabel(if (expected.orderMatters) inOrder else stringResource(R.string.activities_code_expected_result))
        SqlRowsTable(
            stringResource(R.string.activities_code_expected_result),
            expected.columns,
            expected.rows.map { row -> row.map { it.primitive() } },
            rowStates = found?.map { if (it) RowState.Plain else RowState.Missing },
        )
    }
}

/** Main's `QueryFailure`: the engine's own error in the code's font; SQLite not loading is ours, not the query's. */
@Composable
private fun QueryFailure(failure: QueryRun) {
    when (failure) {
        is QueryRun.Error -> {
            RunFailure(runText(failure.message), mine = true)
        }

        QueryRun.Timeout -> {
            val seconds = SandboxLanguage.Sql.timeLimitSeconds
            RunFailure(AnnotatedString(pluralStringResource(R.plurals.activities_code_query_timeout, seconds, seconds)), mine = true)
        }

        QueryRun.TooWide -> {
            RunFailure(AnnotatedString(stringResource(R.string.activities_code_query_too_wide)), mine = true)
        }

        QueryRun.TooManyRows -> {
            RunFailure(AnnotatedString(stringResource(R.string.activities_code_query_too_many_rows)), mine = true)
        }

        else -> {
            RunFailure(
                AnnotatedString(stringResource(R.string.activities_code_runtime_failed, SandboxLanguage.Sql.displayName)),
                mine = false,
            )
        }
    }
}

/** Main's `SqlTableViewer`: a table to query, open at first when it's short. */
@Composable
private fun SqlTableViewer(table: SqlTable) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    var open by rememberSaveable(table.name) { mutableStateOf(table.rows.size <= OPEN_ROW_LIMIT) }
    val state = stringResource(if (open) R.string.disclosure_expanded else R.string.disclosure_collapsed)
    val mono = GeistMono

    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .clickable(role = Role.Button) { open = !open }
                .semantics { stateDescription = state }
                .padding(horizontal = 14.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(painterResource(R.drawable.ic_table), null, Modifier.size(16.dp), tint = colors.onSurfaceVariant)
            Text(table.name, style = MaterialTheme.typography.bodyMedium.copy(fontFamily = mono, fontWeight = FontWeight.SemiBold))
            // An open table names its columns in its own header, so the list shows, whole, only while it's closed.
            if (open) {
                Spacer(Modifier.weight(1f))
            } else {
                Text(
                    table.columns.joinToString(", ") { it.name },
                    Modifier.weight(1f),
                    color = colors.onSurfaceVariant,
                    style = MaterialTheme.typography.labelSmall.copy(fontFamily = mono),
                )
            }
            Text(
                pluralStringResource(R.plurals.activities_code_table_rows, table.rows.size, table.rows.size),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.labelSmall,
            )
            Icon(
                painterResource(if (open) R.drawable.ic_expand_less else R.drawable.ic_expand_more),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = colors.onSurfaceVariant,
            )
        }
        if (open) {
            HorizontalDivider(color = colors.outlineVariant)
            SqlRowsTable(
                caption = stringResource(R.string.activities_code_table_named, table.name),
                columns = table.columns.map { it.name },
                rows = table.rows.map { row -> row.map { it.primitive() } },
                framed = false,
            )
        }
    }
}

@Composable
private fun cellText(
    cell: JsonPrimitive,
    digits: Int?,
): String =
    when {
        cell is JsonNull -> {
            NULL_TEXT
        }

        cell.isString -> {
            cell.content
        }

        else -> {
            cell.doubleOrNull?.let {
                formatNumber(
                    it,
                    currentLocale(),
                    digits ?: sqlPrecision(it),
                    grouping = false,
                    minimumFractionDigits = digits ?: 0,
                )
            }
                ?: cell.content
        }
    }

/** Main's `SqlRowsTable`: columns as wide as their widest cell, scrolling sideways when the table is wider than the screen. */
@Composable
private fun SqlRowsTable(
    caption: String,
    columns: List<String>,
    rows: SqlRows,
    modifier: Modifier = Modifier,
    rowStates: List<RowState>? = null,
    framed: Boolean = true,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    // Digits share one width, so a column of numbers lines up by place.
    val body = MaterialTheme.typography.bodyMedium.withTabularFigures()
    val header = MaterialTheme.typography.labelSmall.copy(fontFamily = GeistMono)
    val digits = columns.indices.map { rows.columnDigits(it) }
    val texts = rows.map { row -> row.mapIndexed { column, cell -> cellText(cell, digits.getOrNull(column)) } }
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val constraints = Constraints(maxWidth = with(density) { 480.dp.roundToPx() })
    val naturalWidths =
        columns.indices.map { column ->
            val widest =
                texts
                    .maxOfOrNull { measurer.measure(it.getOrElse(column) { "" }, body, constraints = constraints).size.width }
                    ?.coerceAtLeast(measurer.measure(columns[column], header, constraints = constraints).size.width)
                    ?: measurer.measure(columns[column], header, constraints = constraints).size.width
            with(density) { widest.toDp() } + CELL_PADDING * 2
        }
    val extra = stringResource(R.string.activities_code_row_extra)
    val missing = stringResource(R.string.activities_code_row_missing)

    val frame = if (framed) Modifier.clip(shape).background(colors.surface).border(1.dp, colors.outlineVariant, shape) else Modifier
    val scroll = rememberScrollState()
    var focused by remember { mutableStateOf(false) }

    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .then(frame)
            .focusRing(focused, shape)
            .semantics { contentDescription = caption },
    ) {
        val natural = naturalWidths.fold(0.dp) { sum, width -> sum + width }
        val tableWidth = maxOf(natural, maxWidth)
        val widths = naturalWidths.map { it * (tableWidth / natural) }
        Column(Modifier.fadingHorizontalScroll(scroll).arrowKeyScroll(scroll) { focused = it }) {
            Row(Modifier.background(tableHeaderColor())) {
                columns.forEachIndexed { index, name ->
                    Text(
                        name,
                        Modifier.width(widths[index]).padding(horizontal = CELL_PADDING, vertical = 6.dp),
                        color = colors.onSurfaceVariant,
                        textAlign = if (digits[index] != null) TextAlign.End else TextAlign.Start,
                        style = header,
                    )
                }
            }
            rows.forEachIndexed { index, row ->
                val state = rowStates?.getOrNull(index) ?: RowState.Plain
                HorizontalDivider(Modifier.width(tableWidth), color = colors.outlineVariant)
                Row(
                    Modifier
                        .background(
                            when (state) {
                                RowState.Extra -> MaterialTheme.zoonk.destructive.copy(alpha = SOFT_ALPHA)
                                RowState.Missing -> colors.tertiary.copy(alpha = SOFT_ALPHA)
                                RowState.Plain -> colors.surface
                            },
                        ).semantics(mergeDescendants = true) {
                            when (state) {
                                RowState.Extra -> stateDescription = extra
                                RowState.Missing -> stateDescription = missing
                                RowState.Plain -> Unit
                            }
                        },
                ) {
                    row.forEachIndexed { column, cell ->
                        val isNumber = digits.getOrNull(column) != null
                        Text(
                            texts[index].getOrElse(column) { "" },
                            Modifier
                                .width(widths.getOrElse(column) { CELL_PADDING * 2 })
                                .padding(horizontal = CELL_PADDING, vertical = 8.dp),
                            color = if (cell is JsonNull) colors.onSurfaceVariant else colors.onSurface,
                            textAlign = if (isNumber) TextAlign.End else TextAlign.Start,
                            style = body.copy(fontStyle = if (cell is JsonNull) FontStyle.Italic else FontStyle.Normal),
                        )
                    }
                }
            }
        }
    }
}

private fun SqlRows.columnDigits(column: Int): Int? {
    val values = mapNotNull { row -> row.getOrNull(column)?.takeUnless { it is JsonNull } }
    if (values.any { it.isString }) return null
    return values.maxOfOrNull {
        it.content
            .toBigDecimal()
            .setScale(sqlPrecision(it.content.toDouble()), RoundingMode.HALF_UP)
            .stripTrailingZeros()
            .scale()
            .coerceAtLeast(0)
    }
}

/**
 * Main's `SqlResult`: the learner's rows, once checked with each row the expected result lacks marked, wherever it sits; rows
 * with other columns than the expected ones can't be told apart row by row, so they go unmarked, and Explain shows the
 * expected rows beside them.
 */
@Composable
private fun SqlResult(
    result: QueryResult,
    expected: ActivityExpectedRows?,
    isStale: Boolean,
    status: String?,
) {
    val states =
        expected?.takeIf { sameColumns(result.columns, it.columns) }?.let {
            compareRows(result.rows, it.rows.map { row -> row.map { cell -> cell.primitive() } }, orderMatters = false)
                .actualMatched
                .map { matched -> if (matched) RowState.Plain else RowState.Extra }
        }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Column(Modifier.alpha(if (isStale) STALE_ALPHA else 1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            ActivityCanvasLabel(
                status ?: if (result.columns.isEmpty()) {
                    stringResource(R.string.activities_code_no_table)
                } else if (result.rows.isEmpty()) {
                    stringResource(R.string.activities_code_result_no_rows)
                } else {
                    pluralStringResource(R.plurals.activities_code_your_result_rows, result.rows.size, result.rows.size)
                },
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
            if (result.columns.isNotEmpty()) {
                SqlRowsTable(
                    stringResource(R.string.activities_code_your_result),
                    result.columns,
                    result.rows,
                    rowStates = states,
                )
            }
        }
        if (isStale) {
            Text(
                stringResource(R.string.activities_code_changed_query),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** Main's `SqlPlaygroundExplain`: the rows the query had to return, the mistakes that miss them and a query that works. */
@Composable
private fun SqlPlaygroundExplain(checked: ActivityChecked) {
    val expected = (checked.expected.interaction as? ActivityExpectedAnswer.ActivityExpectedRowsValue)?.value ?: return
    SqlReview((checked.content as SqlPlaygroundContent).value.fields, expected, checked.isCorrect, checked.answer.rows)
}

@Composable
private fun SqlReview(
    fields: SqlFields,
    expected: ActivityExpectedRows,
    isCorrect: Boolean,
    result: QueryResult?,
) {
    val sandbox = LocalCodeSandbox.current
    val expectedRows = expected.rows.map { row -> row.map { it.primitive() } }
    var solution by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(fields.solution) {
        val run = sandbox.runQuery(fields.solution, fields.tables)
        val works = run is QueryRun.Done && returnsRows(run.result, expected.columns, expectedRows, expected.orderMatters)
        if (works) solution = fields.solution
    }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (!isCorrect) {
            ExpectedSqlResult(expected, compareRows(result?.rows.orEmpty(), expectedRows, expected.orderMatters).expectedFound)
            if (fields.mistakes.isNotEmpty()) {
                ExplainLines {
                    fields.mistakes.forEach { item ->
                        ExplainLine(note = { RichText(item.feedback, style = LocalTextStyle.current) }) {
                            RichText(item.mistake, style = LocalTextStyle.current)
                        }
                    }
                }
            }
        }
        solution?.let {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                val label = stringResource(R.string.activities_code_query_that_works)
                ActivityCanvasLabel(label)
                val shape = RoundedCornerShape(ZoonkRadius.xl)
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(shape)
                        .background(MaterialTheme.colorScheme.surface)
                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                ) {
                    CodeListing(it, SandboxLanguage.Sql.id, label)
                }
            }
        }
    }
}

private val CELL_PADDING = 14.dp

private fun sqlPrecision(value: Double): Int = maxOf(3, fractionDigitsFor(value))
