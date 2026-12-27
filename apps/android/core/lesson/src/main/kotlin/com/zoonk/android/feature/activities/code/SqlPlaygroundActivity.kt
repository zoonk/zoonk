package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldState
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ShownResult
import com.zoonk.android.feature.activities.SkipShown
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.jsonSaver
import com.zoonk.android.feature.activities.rememberMissSound
import com.zoonk.android.feature.activities.rememberWorkText
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.ui.code.CodeListing
import com.zoonk.android.ui.code.rememberCodeScanner
import com.zoonk.android.ui.components.arrowKeyScroll
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.fractionDigitsFor
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ActivityHintRequestWork
import com.zoonk.api.models.ActivityHintRequestWorkSql
import com.zoonk.api.models.ActivityHintRequestWorkSqlRun
import com.zoonk.api.models.PlayableLibraryStepActivityContentSqlPlaygroundFieldsExpected
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import java.math.RoundingMode
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSqlPlaygroundValue as SqlPlaygroundContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentSqlPlaygroundFields as SqlFields

private typealias SqlExpected = PlayableLibraryStepActivityContentSqlPlaygroundFieldsExpected

val sqlPlaygroundRenderer =
    ActivityRenderer(
        practice = PracticeTool(sandbox = true, saysMiss = true),
        canvas = { if (it.preview) ShownQuery(it) else WrittenQuery(it) },
        explain = ActivityExplain({ !it.isCorrect }) { SqlPlaygroundExplain(it) },
    )

/** SQL's own word, never translated. */
private const val NULL_TEXT = "NULL"

private const val OPEN_ROW_LIMIT = 6

private enum class RowState { Plain, Extra, Missing }

private val RunSaver = jsonSaver(sandboxJson, QueryRun.serializer())

/** Main's `ShownQuery`: a finished query that runs in front of the learner, on the tables it asks. */
@Composable
private fun ShownQuery(props: ActivityProps) {
    val fields = (props.content as SqlPlaygroundContent).value.fields
    val sandbox = LocalCodeSandbox.current
    val runtime = rememberSandboxRuntime(sandbox, SandboxLanguage.Sql)
    val scope = rememberCoroutineScope()
    var isRunning by remember { mutableStateOf(false) }
    var run by rememberSaveable(stateSaver = RunSaver) {
        mutableStateOf(
            if (props.shown?.isDone ==
                true
            ) {
                QueryRun.Done(QueryResult(fields.expected.columns, fields.expected.cells))
            } else {
                null
            },
        )
    }
    val result = (run as? QueryRun.Done)?.result?.takeUnless { isRunning }
    val cannotRun = runtime.status == SandboxRuntimeStatus.Failed || (run != null && run !is QueryRun.Done && !isRunning)
    val runQuery: () -> Unit = {
        if (!isRunning) {
            isRunning = true
            scope.launch {
                run = sandbox.runQuery(fields.solution, fields.tables)
                isRunning = false
            }
        }
    }

    ActivityCanvas {
        SqlTables(fields.tables)
        CodeEditor(
            state = rememberTextFieldState(fields.solution),
            scanner = rememberCodeScanner(SandboxLanguage.Sql.id),
            label = stringResource(R.string.activities_code_query),
            onSubmit = {},
            readOnly = true,
        )
        if (result != null) SqlResult(result, expected = null, Modifier.revealWhenShown(result, withBar = true))
        if (cannotRun) RunFailure(AnnotatedString(runtimeFailed(SandboxLanguage.Sql.displayName).text), mine = false)
    }
    if (cannotRun) props.shown?.let { SkipShown(it) }
    if (result != null) {
        ShownResult(props.shown, word = null, replay = runQuery)
    } else if (!cannotRun) {
        SandboxRunAction(isRunning, canRun = true, onRun = runQuery)
    }
}

/** Main's SQL playground: tables to ask, a query to write, and what the database answers. The right rows check themselves. */
@Composable
private fun WrittenQuery(props: ActivityProps) {
    val content = (props.content as SqlPlaygroundContent).value
    val fields = content.fields
    val sandbox = LocalCodeSandbox.current
    val runtime = rememberSandboxRuntime(sandbox, SandboxLanguage.Sql)
    val editorRun = rememberEditorRun()
    val scope = rememberCoroutineScope()
    val onComplete by rememberUpdatedState(props.onComplete)
    val isLocked by rememberUpdatedState(props.isLocked)
    val isExploring = props.isExploring
    val focus = remember { FocusRequester() }
    val opensToAnswer = rememberSaveable { !props.isChecked }
    val query = rememberWorkText("query", if (isExploring) fields.solution else props.answer.query.orEmpty())
    val solutionQuery = rememberTextFieldState(fields.solution)
    var run by rememberSaveable(stateSaver = RunSaver) { mutableStateOf<QueryRun?>(props.answer.rows?.let(QueryRun::Done)) }
    val revealed = props.isChecked && props.answer.isRevealed
    val hints =
        rememberSandboxHints(
            props.stepId,
            ExerciseTemplate.SqlPlayground,
            isExploring,
            props.isChecked,
            props.isCorrect,
            editorRun.isRunning,
        )
    val practice by rememberUpdatedState(LocalPracticeHelp.current)
    val currentHints by rememberUpdatedState(hints)
    val canRun =
        query.text
            .toString()
            .jsTrim()
            .isNotEmpty()

    val missSound by rememberUpdatedState(rememberMissSound())

    fun runQuery() {
        val text = query.text.toString()
        if (isLocked || text.jsTrim().isEmpty() || !editorRun.start()) return
        currentHints?.change(edited = false)
        scope.launch {
            val next = sandbox.runQuery(text, fields.tables)
            editorRun.finish()
            if (isLocked) return@launch
            run = next
            if (!editorRun.showResult(text, query.text.toString()) || isExploring || next == QueryRun.Unavailable) return@launch
            val rows = (next as? QueryRun.Done)?.result
            if (rows != null && fields.isAnsweredBy(rows)) {
                onComplete(rowsAnswer(rows, text))
            } else {
                missSound()
                practice?.progress?.invoke(0, true)
                currentHints?.finish(error = rows == null, matches = emptySet())
            }
        }
    }

    LaunchedEffect(query) {
        snapshotFlow { query.text.toString() }.drop(1).collect { text ->
            if (isLocked) return@collect
            currentHints?.change()
            editorRun.edit(text)
        }
    }

    val shown = run.takeUnless { editorRun.isStale || editorRun.isRunning || revealed }
    val result = (shown as? QueryRun.Done)?.result
    val isAnswering = props.phase == ActivityPhase.Answering
    val failure = shown?.let { failureText(it) }

    ActivityCanvas {
        SqlTables(fields.tables)

        // An answer saved before queries were kept has only its rows to show.
        if (opensToAnswer || query.text.isNotEmpty() || revealed) {
            QueryEditor(
                state = if (revealed) solutionQuery else query,
                snippets = sqlSnippets(fields.solution, fields.tables),
                focus = focus,
                isLocked = props.isLocked || props.isChecked,
                isDone = props.isChecked,
                onRun = { runQuery() },
            )
        }
        val retry = if (runtime.status == SandboxRuntimeStatus.Failed) runtime::retry else null
        if (isExploring) SandboxRunButton(hasRun = shown != null, editorRun.isRunning, canRun, onRun = { runQuery() }, retry)

        when {
            revealed -> {
                ExpectedSqlResult(fields.expected)
            }

            result != null -> {
                SqlResult(
                    result,
                    fields.expected.takeIf { isAnswering },
                    Modifier.revealWhenShown(result, withBar = true),
                )
            }
        }
        runStatus(editorRun.isRunning, runtime.status.runPhase())?.let {
            ActivityCanvasLabel(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        }
        if (runtime.status == SandboxRuntimeStatus.Failed) {
            RunFailure(AnnotatedString(runtimeFailed(SandboxLanguage.Sql.displayName).text), mine = false)
        } else if (failure != null && isExploring) {
            RunFailure(failure, mine = true)
        }

        if (isAnswering) {
            val missed = shown != null && shown != QueryRun.Unavailable && result?.let(fields::isAnsweredBy) != true
            val hint =
                content.practice
                    ?.hints
                    ?.lastOrNull()
                    ?.text
            BarResult(if (missed) ToolResult(line = failure ?: hint?.let(::AnnotatedString)) else null)
            SandboxRunAction(editorRun.isRunning, canRun = canRun || retry != null, onRun = { runQuery() }, retry)
        }
    }
    SandboxHints(
        hints,
        props.isChecked,
        props.navigator,
        editorRun.isRunning,
        work = { queryWork(query.text.toString(), shown) },
        onSolution = { onComplete(revealedAnswer()) },
    )
}

private fun SqlFields.isAnsweredBy(rows: QueryResult): Boolean = returnsRows(rows, expected.columns, expected.cells, expected.orderMatters)

private val SqlExpected.cells: SqlRows get() = rows.map { row -> row.map { it.primitive() } }

/** The query, and the words it takes under it, each one press away and all in sight. */
@Composable
private fun QueryEditor(
    state: TextFieldState,
    snippets: List<CodeSnippet>,
    focus: FocusRequester,
    isLocked: Boolean,
    isDone: Boolean,
    onRun: () -> Unit,
) {
    val controls = remember { BringIntoViewRequester() }
    var editing by remember { mutableStateOf(false) }
    val ime = WindowInsets.ime
    val density = LocalDensity.current
    LaunchedEffect(editing, ime, density) {
        if (editing) snapshotFlow { ime.getBottom(density) }.collect { height -> if (height > 0) controls.bringIntoView() }
    }
    Column(Modifier.bringIntoViewRequester(controls), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box {
            CodeEditor(
                modifier = Modifier.onFocusChanged { editing = it.hasFocus },
                state = state,
                scanner = rememberCodeScanner(SandboxLanguage.Sql.id),
                label = stringResource(R.string.activities_code_query),
                placeholder = "SELECT … FROM …",
                focusRequester = focus,
                onSubmit = onRun,
                readOnly = isLocked,
            )
            if (LocalShowsHand.current) ToolHand(Modifier.align(Alignment.TopEnd).offset(x = HAND_FROM_END, y = HAND_DOWN))
        }
        SnippetBar(snippets, stringResource(R.string.activities_code_sql_words), isDone) { snippet ->
            state.insertSnippet(snippet)
            focus.requestFocus()
        }
    }
}

private val HAND_FROM_END = (-64).dp
private val HAND_DOWN = 24.dp

/** The hint request's caps on a query's run (core's `activity-hint-contract`). */
private const val MAX_HINT_ROWS = 200
private const val MAX_HINT_COLUMNS = 50
private const val MAX_HINT_ERROR = 2000

private fun queryWork(
    query: String,
    run: QueryRun?,
): ActivityHintRequestWork {
    val done = (run as? QueryRun.Done)?.result
    val shown =
        run?.let {
            ActivityHintRequestWorkSqlRun(
                columns = done?.columns.orEmpty().take(MAX_HINT_COLUMNS),
                error = if (done == null) it.problem().take(MAX_HINT_ERROR) else null,
                rows =
                    done
                        ?.rows
                        .orEmpty()
                        .take(MAX_HINT_ROWS)
                        .map { row -> row.take(MAX_HINT_COLUMNS).map { cell -> cell.answerCell() } },
            )
        }
    return ActivityHintRequestWork.ActivityHintRequestWorkSqlValue(
        ActivityHintRequestWorkSql(ActivityHintRequestWorkSql.Kind.SQL, query, shown),
    )
}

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
    expected: SqlExpected,
    found: List<Boolean>? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        val inOrder = stringResource(R.string.activities_code_expected_result_in_order)
        ActivityCanvasLabel(if (expected.orderMatters) inOrder else stringResource(R.string.activities_code_expected_result))
        SqlRowsTable(
            stringResource(R.string.activities_code_expected_result),
            expected.columns,
            expected.cells,
            rowStates = found?.map { if (it) RowState.Plain else RowState.Missing },
        )
    }
}

/** Why a query gave no table, in the engine's own words where they say more than ours. */
@Composable
private fun failureText(run: QueryRun): AnnotatedString? =
    when (run) {
        is QueryRun.Error -> {
            queryError(run.message)
        }

        QueryRun.Timeout -> {
            val seconds = SandboxLanguage.Sql.timeLimitSeconds
            AnnotatedString(pluralStringResource(R.plurals.activities_code_query_timeout, seconds, seconds))
        }

        QueryRun.TooWide -> {
            AnnotatedString(stringResource(R.string.activities_code_query_too_wide))
        }

        QueryRun.TooManyRows -> {
            AnnotatedString(stringResource(R.string.activities_code_query_too_many_rows))
        }

        else -> {
            null
        }
    }

/** SQLite's own words for what a first query gets wrong. */
private val NO_COLUMN = Regex("^no such column: (.+)$")
private val NO_TABLE = Regex("^no such table: (.+)$")
private const val UNFINISHED = "incomplete input"
private val SYNTAX = Regex("^near \"([^\"]+)\": syntax error$")

/** Main's `useQueryError`: why a query didn't run, in the learner's language when it's a mistake a beginner makes. */
@Composable
private fun queryError(message: String): AnnotatedString {
    fun named(pattern: Regex) = pattern.find(message)?.groupValues?.get(1)
    if (message == UNFINISHED) return AnnotatedString(stringResource(R.string.activities_code_query_unfinished))
    named(NO_COLUMN)?.let { return AnnotatedString(stringResource(R.string.activities_code_query_no_column, it)) }
    named(NO_TABLE)?.let { return AnnotatedString(stringResource(R.string.activities_code_query_no_table, it)) }
    named(SYNTAX)?.let { return AnnotatedString(stringResource(R.string.activities_code_query_syntax, it)) }
    return runText(message)
}

/** Main's `SqlTables`: tables narrow enough to share a row do, so the query under them starts on a phone's screen. */
@Composable
private fun SqlTables(tables: List<SqlTable>) {
    val padding = if (tables.size > 1) SHARED_CELL_PADDING else CELL_PADDING
    val natural =
        tables.map { table -> columnWidths(table.columns.map { it.name }, table.texts(), padding).fold(0.dp) { sum, width -> sum + width } }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val rows = mutableListOf<MutableList<Int>>()
        tables.indices.forEach { index ->
            val row =
                rows.lastOrNull()?.takeIf { row ->
                    row.sumOf { (natural[it] + TABLE_GAP).value.toDouble() } + natural[index].value <=
                        maxWidth.value
                }
            (row ?: mutableListOf<Int>().also(rows::add)) += index
        }
        Column(verticalArrangement = Arrangement.spacedBy(TABLE_GAP)) {
            rows.forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(TABLE_GAP)) {
                    row.forEach { index ->
                        SqlTableViewer(
                            tables[index],
                            padding,
                            if (row.size ==
                                1
                            ) {
                                Modifier.fillMaxWidth()
                            } else {
                                Modifier.weight(natural[index].value)
                            },
                        )
                    }
                }
            }
        }
    }
}

private val TABLE_GAP = 8.dp
private val SHARED_CELL_PADDING = 10.dp

/** A table the learner asks things of. A long one folds, so the query stays on the screen. */
@Composable
private fun SqlTableViewer(
    table: SqlTable,
    padding: Dp,
    modifier: Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val isLong = table.rows.size > OPEN_ROW_LIMIT
    var open by rememberSaveable(table.name) { mutableStateOf(!isLong) }
    val state = stringResource(if (open) R.string.disclosure_expanded else R.string.disclosure_collapsed)
    val folds =
        if (isLong) {
            Modifier.heightIn(min = 48.dp).clickable(role = Role.Button) { open = !open }.semantics { stateDescription = state }
        } else {
            Modifier
        }

    Column(
        modifier
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape),
    ) {
        Row(
            Modifier.fillMaxWidth().then(folds).padding(horizontal = padding, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(table.name, style = MaterialTheme.typography.bodyMedium.copy(fontFamily = GeistMono, fontWeight = FontWeight.SemiBold))
            // An open table names its columns in its own header, so the list shows, whole, only while it's closed.
            Text(
                if (open) "" else table.columns.joinToString(", ") { it.name },
                Modifier.weight(1f),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.labelSmall.copy(fontFamily = GeistMono),
            )
            if (isLong) {
                Icon(
                    painterResource(if (open) R.drawable.ic_expand_less else R.drawable.ic_expand_more),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = colors.onSurfaceVariant,
                )
            }
        }
        if (open) {
            HorizontalDivider(color = colors.outlineVariant)
            SqlRowsTable(
                caption = stringResource(R.string.activities_code_table_named, table.name),
                columns = table.columns.map { it.name },
                rows = table.rows.map { row -> row.map { it.primitive() } },
                framed = false,
                padding = padding,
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

@Composable
private fun SqlRows.texts(): List<List<String>> {
    val digits = List(maxOfOrNull { it.size } ?: 0) { columnDigits(it) }
    return map { row -> row.mapIndexed { column, cell -> cellText(cell, digits.getOrNull(column)) } }
}

@Composable
private fun SqlTable.texts() = rows.map { row -> row.map { it.primitive() } }.texts()

/** Each column as wide as its widest cell or its name. */
@Composable
private fun columnWidths(
    columns: List<String>,
    texts: List<List<String>>,
    padding: Dp,
): List<Dp> {
    val measurer = rememberTextMeasurer()
    val body = sqlCellStyle()
    val header = sqlHeaderStyle()
    return with(LocalDensity.current) {
        val constraints = Constraints(maxWidth = 480.dp.roundToPx())
        columns.mapIndexed { column, name ->
            val cells = texts.maxOfOrNull { measurer.measure(it.getOrElse(column) { "" }, body, constraints = constraints).size.width } ?: 0
            maxOf(cells, measurer.measure(name, header, constraints = constraints).size.width).toDp() + padding * 2
        }
    }
}

/** Digits share one width, so a column of numbers lines up by place. */
@Composable
private fun sqlCellStyle() = MaterialTheme.typography.bodyMedium.withTabularFigures()

@Composable
private fun sqlHeaderStyle() = MaterialTheme.typography.labelSmall.copy(fontFamily = GeistMono)

/** Main's `SqlRowsTable`: columns as wide as their widest cell, scrolling sideways when the table is wider than the screen. */
@Composable
private fun SqlRowsTable(
    caption: String,
    columns: List<String>,
    rows: SqlRows,
    rowStates: List<RowState>? = null,
    framed: Boolean = true,
    padding: Dp = CELL_PADDING,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val body = sqlCellStyle()
    val header = sqlHeaderStyle()
    val digits = columns.indices.map { rows.columnDigits(it) }
    val texts = rows.texts()
    val naturalWidths = columnWidths(columns, texts, padding)
    val extra = stringResource(R.string.activities_code_row_extra)
    val missing = stringResource(R.string.activities_code_row_missing)

    val frame = if (framed) Modifier.clip(shape).background(colors.surface).border(1.dp, colors.outlineVariant, shape) else Modifier
    val scroll = rememberScrollState()
    var focused by remember { mutableStateOf(false) }

    BoxWithConstraints(
        Modifier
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
                        Modifier.width(widths[index]).padding(horizontal = padding, vertical = 6.dp),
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
                                .width(widths.getOrElse(column) { padding * 2 })
                                .padding(horizontal = padding, vertical = 8.dp),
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

private fun QueryResult.matching(expected: SqlExpected): RowMatch? = matchRows(this, expected.columns, expected.cells)

/**
 * Main's `SqlResult`: what came back. After a try ([expected]) the rows that shouldn't have are marked, and what's missing is left
 * unsaid; rows with other columns than the expected ones can't be told apart row by row, so they go unmarked.
 */
@Composable
private fun SqlResult(
    result: QueryResult,
    expected: SqlExpected?,
    modifier: Modifier,
) {
    val states = expected?.let { result.matching(it) }?.actualMatched?.map { matched -> if (matched) RowState.Plain else RowState.Extra }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        ActivityCanvasLabel(
            when {
                result.columns.isEmpty() -> stringResource(R.string.activities_code_no_table)
                result.rows.isEmpty() -> stringResource(R.string.activities_code_result_no_rows)
                else -> pluralStringResource(R.plurals.activities_code_your_result_rows, result.rows.size, result.rows.size)
            },
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        if (result.columns.isNotEmpty()) {
            SqlRowsTable(stringResource(R.string.activities_code_your_result), result.columns, result.rows, rowStates = states)
        }
    }
}

@Composable
private fun SqlPlaygroundExplain(checked: ActivityChecked) {
    SqlReview((checked.content as SqlPlaygroundContent).value.fields, checked.isCorrect, checked.answer.rows)
}

@Composable
private fun SqlReview(
    fields: SqlFields,
    isCorrect: Boolean,
    result: QueryResult?,
) {
    val sandbox = LocalCodeSandbox.current
    var solution by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(fields.solution) {
        val run = sandbox.runQuery(fields.solution, fields.tables)
        val works = run is QueryRun.Done && fields.isAnsweredBy(run.result)
        if (works) solution = fields.solution
    }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (!isCorrect) {
            ExpectedSqlResult(fields.expected, result?.matching(fields.expected)?.expectedFound)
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
