package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.OutputTransformation
import androidx.compose.foundation.text.input.TextFieldBuffer
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.delete
import androidx.compose.foundation.text.input.insert
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.ui.code.CodeColors
import com.zoonk.android.ui.code.CodeScanner
import com.zoonk.android.ui.code.CodeToken
import com.zoonk.android.ui.code.DrawnIndent
import com.zoonk.android.ui.code.codeColors
import com.zoonk.android.ui.code.codeColumnWidth
import com.zoonk.android.ui.code.codeIndent
import com.zoonk.android.ui.code.codeLineText
import com.zoonk.android.ui.code.gluedIndent
import com.zoonk.android.ui.code.hanging
import com.zoonk.android.ui.code.highlightCode
import com.zoonk.android.ui.code.rememberWrapHang
import com.zoonk.android.ui.code.styledCodeLine
import com.zoonk.android.ui.code.wrapMarks
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.SecondaryButton
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.milliseconds

/** The app's one sandbox; the lesson screen provides it. */
val LocalCodeSandbox = staticCompositionLocalOf<CodeSandbox> { error("The lesson screen provides the code sandbox") }

val LocalCodeRuns = staticCompositionLocalOf<CodeRuns> { error("The lesson screen provides the code runs") }

private fun TextFieldBuffer.addCodeStyles(
    lines: List<List<CodeToken>>,
    colors: CodeColors,
) {
    var offset = 0
    lines.forEach { tokens ->
        val line = styledCodeLine(tokens, colors, field = true)
        line.spanStyles.forEach { span -> addStyle(span.item, offset + span.start, offset + span.end) }
        offset += line.length + 1
    }
}

/** An editor's whole text, colored as it reads. */
private data class Highlighting(
    private val scanner: CodeScanner,
    private val colors: CodeColors,
) : OutputTransformation {
    override fun TextFieldBuffer.transformOutput() {
        addCodeStyles(highlightCode(asCharSequence().toString(), scanner), colors)
    }
}

/**
 * One line of a program in the colors the whole program gives it, while they spell the field's text: as the learner
 * types, the field changes before the program colors it again.
 */
private data class LineHighlighting(
    private val tokens: List<CodeToken>,
    private val colors: CodeColors,
    private val indent: DrawnIndent,
) : OutputTransformation {
    override fun TextFieldBuffer.transformOutput() {
        val text = asCharSequence().toString()
        val leading = text.takeWhile { it == ' ' || it == '\t' }.length
        // Shown, never typed, so the line keeps its first word on its first row.
        gluedIndent(text).forEachIndexed { index, char ->
            if (char != text[index]) replace(index, index + 1, char.toString())
        }
        if (codeLineText(tokens) == text) addCodeStyles(listOf(tokens), colors)
        indent.spacing?.let { spacing -> addStyle(spacing, 0, leading) }
    }
}

internal val codeKeyboard =
    KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Ascii)

private fun KeyEvent.isEnter() = key == Key.Enter || key == Key.NumPadEnter

internal val CODE_FIELD_TOUCH_HEIGHT = 48.dp

/** One line stays one line: a pasted line break goes, as main's field drops it. */
private val OneLine =
    InputTransformation {
        val text = asCharSequence()
        for (index in text.indices.reversed()) {
            if (text[index] == '\n' || text[index] == '\r') delete(index, index + 1)
        }
    }

/**
 * Main's `ActivityCodeLineInput`: one line of code to edit in place; Enter runs the program. Where the listing [wraps], the
 * line wraps with it: its extra rows hang at its indentation, never past a third of its width, each marked with an arrow
 * under its number, as the lines around it are. [tokens] are the line's colors as the whole program reads them, so a
 * comment or string that opened on an earlier line colors it too. [room] is a line the field may later show in its place,
 * whose rows it keeps from the start, as main's does.
 */
@Composable
internal fun CodeLineField(
    state: TextFieldState,
    tokens: List<CodeToken>,
    label: String,
    readOnly: Boolean,
    wraps: Boolean,
    onSubmit: () -> Unit,
    modifier: Modifier = Modifier,
    deepest: Int = 0,
    room: String? = null,
) {
    val style = MaterialTheme.zoonkType.code
    val hang = rememberWrapHang()
    val column = codeColumnWidth(style)
    val fontSize = with(LocalDensity.current) { style.fontSize.toPx() }
    val drawn = if (wraps) hang.indent(codeIndent(state.text.toString()), deepest, column, fontSize) else DrawnIndent.None
    val roomDrawn = room?.takeIf { wraps }?.let { hang.indent(codeIndent(it), deepest, column, fontSize) }
    var rows by remember { mutableStateOf<(() -> TextLayoutResult?)?>(null) }
    val arrow = painterResource(R.drawable.ic_corner_down_right)
    val ink = MaterialTheme.colorScheme.onSurfaceVariant

    BasicTextField(
        state = state,
        modifier =
            modifier
                .then(hang.measure)
                .heightIn(min = CODE_FIELD_TOUCH_HEIGHT)
                .semantics { contentDescription = label }
                .onPreviewKeyEvent { event ->
                    if (!event.isEnter()) return@onPreviewKeyEvent false
                    if (event.type == KeyEventType.KeyDown && event.nativeKeyEvent.repeatCount == 0) onSubmit()
                    true
                },
        readOnly = readOnly,
        inputTransformation = OneLine,
        textStyle = style.copy(color = MaterialTheme.colorScheme.onSurface).hanging(drawn),
        keyboardOptions = codeKeyboard.copy(imeAction = ImeAction.Done),
        lineLimits = if (wraps) TextFieldLineLimits.MultiLine() else TextFieldLineLimits.SingleLine,
        onKeyboardAction = { onSubmit() },
        onTextLayout = { result -> rows = result },
        outputTransformation = LineHighlighting(tokens, codeColors(), drawn),
        cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
        decorator = { field ->
            Box(contentAlignment = Alignment.CenterStart) {
                Box {
                    Box(if (wraps) Modifier.wrapMarks(arrow, ink, { rows?.invoke() }) else Modifier) { field() }
                    if (room != null && roomDrawn != null) {
                        Text(
                            roomDrawn.on(AnnotatedString(gluedIndent(room))),
                            Modifier.alpha(0f).clearAndSetSemantics {},
                            style = style.hanging(roomDrawn),
                        )
                    }
                }
            }
        },
    )
}

/**
 * Main's `ActivityCodeEditor`: highlighted code that wraps at the editor's edge. Enter starts a new
 * line and Ctrl or Cmd with Enter runs it.
 */
@Composable
internal fun CodeEditor(
    state: TextFieldState,
    scanner: CodeScanner,
    label: String,
    placeholder: String,
    focusRequester: FocusRequester,
    onSubmit: () -> Unit,
    readOnly: Boolean,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val style = MaterialTheme.zoonkType.code.copy(color = colors.onSurface)
    var focused by remember { mutableStateOf(false) }
    val measurer = rememberTextMeasurer()
    val arrow = painterResource(R.drawable.ic_corner_down_right)
    val numberStyle = style.copy(color = colors.onSurfaceVariant)
    val digits = (state.text.count { it == '\n' } + 1).toString().length
    val gutter =
        with(LocalDensity.current) {
            measurer
                .measure("0".repeat(digits), numberStyle)
                .size.width
                .toDp() + 6.dp
        }
    var layout by remember { mutableStateOf<(() -> TextLayoutResult?)?>(null) }
    Box(modifier.fillMaxWidth().codeField(colors, focused)) {
        BasicTextField(
            state = state,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .padding(horizontal = EDITOR_PADDING, vertical = 12.dp)
                    .focusRequester(focusRequester)
                    .onFocusChanged { focused = it.isFocused }
                    .semantics { contentDescription = label }
                    .onPreviewKeyEvent { event ->
                        val submit = event.isEnter() && (event.isCtrlPressed || event.isMetaPressed)
                        if (submit && event.type == KeyEventType.KeyDown) onSubmit()
                        submit
                    },
            readOnly = readOnly,
            textStyle = style,
            keyboardOptions = codeKeyboard,
            onTextLayout = { layout = it },
            outputTransformation = Highlighting(scanner, codeColors()),
            cursorBrush = SolidColor(colors.primary),
            decorator = { field ->
                Box(
                    Modifier
                        .padding(
                            start = gutter,
                        ).wrapMarks(arrow, colors.onSurfaceVariant, { layout?.invoke() }, gap = 6.dp)
                        .drawBehind {
                            val lines = layout?.invoke() ?: return@drawBehind
                            val text = lines.layoutInput.text
                            var number = 0
                            for (line in 0 until lines.lineCount) {
                                val start = lines.getLineStart(line)
                                val first = start == 0 || text[start - 1] == '\n'
                                if (!first) continue
                                number++
                                val label = measurer.measure(number.toString(), numberStyle)
                                drawText(
                                    label,
                                    topLeft =
                                        Offset(
                                            -6.dp.toPx() - label.size.width,
                                            lines.getLineBaseline(line) - label.firstBaseline,
                                        ),
                                )
                            }
                        },
                ) {
                    if (state.text.isEmpty()) Text(placeholder, color = colors.onSurfaceVariant, style = style)
                    field()
                }
            },
        )
    }
}

/** Saves drafts keyed by [key]'s text, like edited lines by number, for `rememberSaveable`. */
internal fun <K> draftsSaver(key: (String) -> K) =
    Saver<Map<K, String>, ArrayList<String>>(
        save = { drafts -> drafts.flatMapTo(ArrayList()) { (k, text) -> listOf(k.toString(), text) } },
        restore = { saved -> saved.chunked(2).associate { (k, text) -> key(k) to text } },
    )

/** Main's `CodeSnippet`: [before] goes in front of the selection and [after] behind it. */
data class CodeSnippet(
    val label: String,
    val name: String,
    val before: String,
    val after: String = "",
)

/** Main's `insertAtCursor`: wraps the selection in the snippet and puts the cursor after what it wrapped. */
fun TextFieldState.insertSnippet(snippet: CodeSnippet) {
    edit {
        val start = selection.min
        val end = selection.max
        insert(end, snippet.after)
        insert(start, snippet.before)
        selection = TextRange(end + snippet.before.length)
    }
}

/** Main's `ActivitySnippetBar`: buttons that type a symbol or name, each named for TalkBack when its label is a symbol. */
@Composable
internal fun SnippetBar(
    snippets: List<CodeSnippet>,
    label: String,
    enabled: Boolean,
    onInsert: (CodeSnippet) -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .semantics { contentDescription = label }
            .fadingHorizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        snippets.forEach { snippet ->
            SecondaryButton(
                onClick = { onInsert(snippet) },
                modifier =
                    Modifier
                        .heightIn(min = 48.dp)
                        .widthIn(min = 48.dp)
                        .then(
                            if (snippet.name == snippet.label) {
                                Modifier
                            } else {
                                Modifier.semantics { contentDescription = "${snippet.label}, ${snippet.name}" }
                            },
                        ),
                enabled = enabled,
                contentPadding = PaddingValues(horizontal = 12.dp),
            ) {
                Text(snippet.label, style = MaterialTheme.typography.bodyMedium.copy(fontFamily = GeistMono))
            }
        }
    }
}

/** Main's `solution` for the run bar: the working code's toggle, which covers the bar once [available], after a miss. */
internal class SolutionSwap(
    val available: Boolean,
    val showsSolution: Boolean,
    val onToggle: () -> Unit,
)

/**
 * Main's `SandboxRunBar`: Run, filled while the screen waits for its answer ([primary]) and outlined otherwise, then the hint's
 * seat ([hint]) and Start over as an icon, which holds its room from the start, disabled until there's something to undo
 * ([onReset]). Runs wait for the runtime, so Run works while it loads. A checked board keeps the bar it had, Try again
 * included, [isLocked], so the bar keeps its rows; [canRun] is whether Run may start apart from that. A run that didn't happen
 * through no fault of the program's puts Try again ([onRetry]) in Run's place, and a refused run's [notice] takes Run's place
 * and Start over's. Once [solution] is available, its toggle covers the bar in the same room.
 */
@Composable
internal fun SandboxRunBar(
    hasRun: Boolean,
    isExploring: Boolean,
    isLocked: Boolean,
    isRunning: Boolean,
    onRun: () -> Unit,
    onReset: (() -> Unit)? = null,
    canRun: Boolean = true,
    onRetry: (() -> Unit)? = null,
    primary: Boolean = false,
    hint: (@Composable () -> Unit)? = null,
    notice: (@Composable () -> Unit)? = null,
    solution: SolutionSwap? = null,
) {
    val swapped = solution?.available == true
    val startOver = stringResource(R.string.activities_code_start_over)
    Box {
        RunRow(
            modifier = if (swapped) Modifier.holdsRoomOnly() else Modifier,
            mainFills = notice != null,
            main = {
                when {
                    notice != null -> {
                        Box { notice() }
                    }

                    onRetry != null -> {
                        OutlinedButton(
                            onClick = onRetry,
                            enabled = !isLocked,
                            leadingIcon = { ButtonIcon(R.drawable.ic_refresh) },
                            size = ButtonSize.Large,
                        ) {
                            Text(stringResource(R.string.load_failed_try_again))
                        }
                    }

                    else -> {
                        val label: @Composable RowScope.() -> Unit = {
                            Text(
                                stringResource(
                                    if (isExploring &&
                                        hasRun
                                    ) {
                                        R.string.activities_code_run_again
                                    } else {
                                        R.string.activities_code_run
                                    },
                                ),
                            )
                        }
                        val icon: @Composable () -> Unit = { ButtonIcon(R.drawable.ic_play_arrow) }
                        if (primary && !isLocked) {
                            Button(
                                onClick = onRun,
                                enabled = canRun,
                                busy = isRunning,
                                leadingIcon = icon,
                                size = ButtonSize.Large,
                                content = label,
                            )
                        } else {
                            OutlinedButton(
                                onClick = onRun,
                                enabled = canRun && !isLocked,
                                busy = isRunning,
                                leadingIcon = icon,
                                size = ButtonSize.Large,
                                content = label,
                            )
                        }
                    }
                }
            },
            seat = hint,
            startOver =
                if (solution != null && notice == null) {
                    {
                        OutlinedIconButton(
                            onClick = { onReset?.invoke() },
                            modifier = Modifier.semantics { contentDescription = startOver },
                            enabled = !isLocked && !isRunning && onReset != null,
                            size = ButtonSize.Large,
                        ) {
                            ButtonIcon(R.drawable.ic_refresh)
                        }
                    }
                } else {
                    null
                },
        )
        if (solution != null) {
            Box(if (swapped) Modifier else Modifier.holdsRoomOnly()) {
                SolutionToggle(solution.showsSolution, solution.onToggle)
            }
        }
    }
}

/**
 * The run bar's row: Run ([main]), the hint's [seat] and [startOver] side by side, Run and the seat sharing what's left as
 * equals unless a label needs more, and all of one height. When the row can't hold them whole, as at the largest text sizes,
 * the seat and Start over wrap under Run together, so no label breaks mid-word; [mainFills] gives [main] a row of its own.
 */
@Composable
private fun RunRow(
    main: @Composable () -> Unit,
    seat: (@Composable () -> Unit)?,
    startOver: (@Composable () -> Unit)?,
    mainFills: Boolean,
    modifier: Modifier = Modifier,
) {
    Layout(
        contents = listOf(main, seat ?: {}, startOver ?: {}),
        modifier = modifier.fillMaxWidth(),
    ) { (mains, seats, icons), constraints ->
        val gap = RUN_ROW_GAP.roundToPx()
        val width = constraints.maxWidth
        val shared = (mains + seats).map { RunRowItem(it, it.maxIntrinsicWidth(Constraints.Infinity), shares = true) }
        val fixed = icons.map { RunRowItem(it, it.maxIntrinsicWidth(Constraints.Infinity), shares = false) }
        val items = shared + fixed
        val oneRow = !mainFills && items.sumOf { it.natural } + gap * (items.size - 1) <= width
        val rows = if (oneRow) listOf(items) else listOf(shared.take(1), shared.drop(1) + fixed).filter { it.isNotEmpty() }
        var top = 0
        val placed =
            rows.map { row ->
                val widths = runRowWidths(row, width - gap * (row.size - 1))
                val height = row.indices.filter { row[it].shares }.maxOfOrNull { row[it].measurable.maxIntrinsicHeight(widths[it]) } ?: 0
                val placeables =
                    row.mapIndexed { index, item ->
                        item.measurable.measure(
                            if (item.shares) {
                                Constraints.fixed(widths[index], height)
                            } else {
                                Constraints(maxWidth = widths[index], minHeight = height)
                            },
                        )
                    }
                val rowHeight = maxOf(height, placeables.maxOf { it.height })
                (top to rowHeight to placeables).also { top += rowHeight + gap }
            }
        layout(width, (top - gap).coerceAtLeast(0)) {
            placed.forEach { (place, placeables) ->
                val (rowTop, rowHeight) = place
                var x = 0
                placeables.forEach { placeable ->
                    placeable.placeRelative(x, rowTop + (rowHeight - placeable.height) / 2)
                    x += placeable.width + gap
                }
            }
        }
    }
}

private class RunRowItem(
    val measurable: Measurable,
    val natural: Int,
    val shares: Boolean,
)

/**
 * A row's widths in [room]: fixed items take their own, and the sharing ones split the rest equally, except that one whose
 * label needs more than its share takes what it needs first.
 */
private fun runRowWidths(
    row: List<RunRowItem>,
    room: Int,
): List<Int> {
    val left = room - row.filterNot { it.shares }.sumOf { it.natural }
    val sharing = row.filter { it.shares }
    val wide = sharing.filter { it.natural * sharing.size > left }.toSet()
    val rest = (left - wide.sumOf { it.natural }).coerceAtLeast(0)
    val share = if (sharing.size > wide.size) rest / (sharing.size - wide.size) else 0
    return row.map { item ->
        when {
            !item.shares -> minOf(item.natural, room)
            item in wide -> minOf(item.natural, left)
            else -> share
        }
    }
}

private val RUN_ROW_GAP = 8.dp

/** The working code's toggle, holding the room of both its labels so switching never changes its height. */
@Composable
private fun SolutionToggle(
    showsSolution: Boolean,
    onToggle: () -> Unit,
) {
    OutlinedButton(
        onClick = onToggle,
        modifier = Modifier.fillMaxWidth(),
        leadingIcon = { ButtonIcon(R.drawable.ic_code) },
        size = ButtonSize.Large,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(stringResource(R.string.activities_code_show_working), if (showsSolution) Modifier.reservesRoom() else Modifier)
            Text(stringResource(R.string.activities_code_show_yours), if (showsSolution) Modifier else Modifier.reservesRoom())
        }
    }
}

/** Holds a control's room without placing it, so nothing in it is drawn, pressed, focused or heard. */
internal fun Modifier.holdsRoomOnly(): Modifier =
    reservesRoom().layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height) {}
    }

/** Main's `useRunProblem`: why the last run didn't happen, for the one ⊗ row under Run; [mine] when the program is the learner's to fix. */
internal data class RunProblem(
    val text: String,
    val mine: Boolean,
)

@Composable
internal fun runtimeFailed(runtimeName: String) =
    RunProblem(stringResource(R.string.activities_code_runtime_failed, runtimeName), mine = false)

/** A run on this device waits only for its runtime to load. */
internal fun SandboxRuntimeStatus.runPhase(): CodeRunPhase =
    if (this == SandboxRuntimeStatus.Loading) CodeRunPhase.Starting else CodeRunPhase.Running

/**
 * Main's `useRunStatus`: what a run is doing, for the place its result will appear, once it has taken long enough to notice, so a
 * quick one doesn't flash a line, in words short enough for half a phone's width at any text size.
 */
@Composable
internal fun runStatus(
    isRunning: Boolean,
    phase: CodeRunPhase?,
): String? {
    val slow by produceState(false, isRunning) {
        value = false
        if (isRunning) {
            delay(RUN_STATUS_DELAY)
            value = true
        }
    }
    if (!isRunning || !slow) return null

    return when (phase) {
        null, CodeRunPhase.Starting -> stringResource(R.string.activities_code_phase_starting)
        CodeRunPhase.Compiling -> stringResource(R.string.activities_code_phase_compiling)
        CodeRunPhase.Running -> stringResource(R.string.activities_code_phase_running)
    }
}

private val RUN_STATUS_DELAY = 400.milliseconds

/**
 * Main's `RunFailure`: why a run stopped or didn't happen, after the ⊗ mark. The learner's own failures (their program's error,
 * its loop, its length) are [mine], in the error's red; ours (the connection, our servers, a runtime that didn't load) are in
 * the muted ink, so they don't read as the learner's mistake. Words are ours; only the program's or compiler's own text is set
 * in code ([runText]).
 */
@Composable
internal fun RunFailure(
    text: AnnotatedString,
    mine: Boolean,
    modifier: Modifier = Modifier,
) {
    val style = MaterialTheme.typography.bodyMedium
    val ink = if (mine) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        LineMarker(style) { Icon(painterResource(R.drawable.ic_cancel), null, Modifier.size(16.dp), tint = ink) }
        Text(text, color = ink, style = style)
    }
}

internal fun runText(text: String): AnnotatedString = buildAnnotatedString { withStyle(SpanStyle(fontFamily = GeistMono)) { append(text) } }

/** Main's code field: a box on the page's background, its line in ink with a ring outside while it has focus. */
internal fun Modifier.codeField(
    colors: ColorScheme,
    focused: Boolean,
): Modifier {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    return focusRing(shape, colors.primary) { focused }
        .clip(shape)
        .background(colors.surface)
        .border(1.dp, if (focused) colors.primary else colors.outlineVariant, shape)
}

/** Main's `bg-muted/60` behind a table's column names. */
@Composable
internal fun tableHeaderColor(): Color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = TABLE_HEADER_ALPHA)

internal const val SOFT_ALPHA = 0.12f
private const val TABLE_HEADER_ALPHA = 0.6f
internal const val STALE_ALPHA = 0.6f
private val EDITOR_PADDING = 12.dp
