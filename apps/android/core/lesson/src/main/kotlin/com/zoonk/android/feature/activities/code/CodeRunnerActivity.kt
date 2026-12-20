package com.zoonk.android.feature.activities.code

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ReportWork
import com.zoonk.android.feature.activities.jsonSaver
import com.zoonk.android.feature.activities.rememberWorkText
import com.zoonk.android.feature.activities.restoredWork
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.code.CodeFrame
import com.zoonk.android.ui.code.CodeLine
import com.zoonk.android.ui.code.CodeLineText
import com.zoonk.android.ui.code.CodeLineTone
import com.zoonk.android.ui.code.CodeListing
import com.zoonk.android.ui.code.ProgramOutput
import com.zoonk.android.ui.code.codeColumnWidth
import com.zoonk.android.ui.code.codeIndent
import com.zoonk.android.ui.code.currentCodeLanguages
import com.zoonk.android.ui.code.editableCode
import com.zoonk.android.ui.code.highlightCode
import com.zoonk.android.ui.code.rememberCodeScanner
import com.zoonk.android.ui.code.rememberSpokenCode
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ActivityHintRequestWork
import com.zoonk.api.models.ActivityHintRequestWorkCode
import com.zoonk.api.models.ActivityHintRequestWorkCodeEditsInner
import com.zoonk.api.models.ActivityHintRequestWorkCodeRun
import com.zoonk.api.models.TutorActivityCodeRunnerFields
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCodeRunnerValue as CodeRunnerContent

val codeRunnerRenderer =
    ActivityRenderer(
        practice = PracticeTool(sandbox = true),
        badge = { null },
        canvas = { CodeRunnerActivity(it) },
    )

private val RunSaver = jsonSaver(sandboxJson, ProgramRun.serializer())

private val SourceSaver = jsonSaver(sandboxJson, RunSource.serializer())

/**
 * Main's `CodeRunnerActivity`. A finished run on the activity's own input that prints the expected output is the answer, and
 * it checks itself at once, so the screen has no Check: the bar waits as Continue. Any other run is only seen. Stuck, the
 * learner asks for a hint in the run row's seat, then for the Solution, a neutral reveal of the working code.
 */
@Composable
private fun CodeRunnerActivity(props: ActivityProps) {
    val fields = (props.content as CodeRunnerContent).value.fields
    val catalog = currentCodeLanguages()
    val language =
        remember(fields.language, props.codeLanguage, catalog) { ProgramLanguage.of(fields.language, props.codeLanguage, catalog) }
    if (props.preview) {
        CodeListing(fields.starterCode, language.id, fields.fileName ?: language.name)
        return
    }
    val interpreter = language.interpreter
    val server = if (interpreter == null) codeRunModel(props.stepId) else null
    val sandbox = LocalCodeSandbox.current
    val runtime = if (interpreter != null) rememberSandboxRuntime(sandbox, interpreter) else null
    val editorRun = rememberEditorRun()
    val scope = rememberCoroutineScope()
    val tracker = LocalEventTracker.current
    val lessonId = LocalExerciseHelp.current?.lessonId
    val onAnswerChange by rememberUpdatedState(props.onAnswerChange)
    val onComplete by rememberUpdatedState(props.onComplete)
    val isLocked by rememberUpdatedState(props.isLocked)
    val isExploring = props.isExploring
    val expected = fields.expectedOutput.takeUnless { isExploring }
    val matches = props.answer.output?.let { sameOutput(it, fields.expectedOutput) } == true
    val reopenedRight = rememberSaveable { props.isChecked && matches }
    var toggled by rememberSaveable { mutableStateOf(false) }
    val showsSolution = props.isChecked && props.answer.isRevealed != toggled
    val original =
        when {
            isExploring -> fields.solution
            reopenedRight -> props.answer.source ?: fields.solution
            else -> fields.starterCode
        }
    val lines = original.lines()
    val edits = restoredWork("edits") { emptyMap<Int, String>() }
    val editors =
        fields.editableLines.map(Long::toInt).filter { it in 1..lines.size }.associateWith { number ->
            rememberTextFieldState(edits[number] ?: lines[number - 1])
        }
    // The working code's lines in the learner's fields' place, read-only, so they keep the fields' room.
    ReportWork("edits", editors.mapValues { it.value.text.toString() }.filter { (number, text) -> text != lines[number - 1] })
    val solutionLines = fields.solution.lines()
    val solutionEditors =
        fields.editableLines.map(Long::toInt).filter { it in 1..solutionLines.size }.associateWith { number ->
            rememberTextFieldState(solutionLines[number - 1])
        }
    val activityInput = fields.input.orEmpty()
    val inputField = rememberWorkText("text", activityInput.joinToString("\n"))
    val solutionInput = rememberTextFieldState(activityInput.joinToString("\n"))
    var run by rememberSaveable(stateSaver = RunSaver) { mutableStateOf(props.answer.output?.let(ProgramRun::printed)) }
    // What the shown run ran; null for an answer opened again, which ran the activity's own input.
    var ran by rememberSaveable(stateSaver = SourceSaver) { mutableStateOf<RunSource?>(null) }

    fun currentProgram() = programWithEdits(original, editors.mapValues { it.value.text.toString() })

    fun currentInput() = if (showsSolution) activityInput else inputLines(inputField.text.toString(), activityInput)

    fun currentSource() = RunSource(currentProgram(), currentInput())

    val program = currentProgram()
    // Run and Enter can retain a callback from an older composition.
    val readSource by rememberUpdatedState(newValue = { currentSource() })
    val input = currentInput()
    val inputEdited = input != activityInput
    val edited = editors.any { (number, state) -> state.text.toString() != lines[number - 1] }
    val refusal = (server?.issue?.value as? ServerRunIssue.Limited)?.limit
    val limit = liveLimit(refusal)
    // Enter in a line runs too, so a refusal that holds stops it as it stops Run.
    val refused by rememberUpdatedState(limit != null)
    val isRunning = server?.isRunning ?: editorRun.isRunning
    val hints =
        rememberSandboxHints(props.stepId, ExerciseTemplate.CodeRunner, isExploring, props.isChecked, props.isCorrect, isRunning)
    val practice by rememberUpdatedState(LocalPracticeHelp.current)
    val currentHints by rememberUpdatedState(hints)
    val shownRun = run.takeUnless { editorRun.isStale || showsSolution }

    fun show(
        result: ProgramRun,
        source: RunSource,
    ) {
        run = result
        ran = source
        val current = editorRun.showResult(runKey(source), runKey(readSource()))
        if (!current || expected == null || result.stop == ProgramStop.Unavailable) return
        val done = result.stop == ProgramStop.Done
        val comparable = done && source.input == activityInput
        if (comparable && sameOutput(result.output, expected)) {
            lessonId?.let { tracker.track(AnalyticsEvent.ActivitySelfChecked(it, ExerciseTemplate.CodeRunner.id)) }
            onComplete(outputAnswer(result.output, result.runId, source.code))
            return
        }
        if (!done || comparable) practice?.progress?.invoke(0, true)
        currentHints?.finish(error = !done, matches = if (comparable) matchingLines(expected, result.output) else emptySet())
    }

    fun runProgram() {
        if (isLocked || refused) return
        val source = readSource()
        currentHints?.change(null, edited = false)
        if (server != null || interpreter == null) {
            server?.run(source, language.id)
            return
        }
        if (!editorRun.start()) return
        scope.launch {
            val result = sandbox.runProgram(source.code, interpreter, source.input)
            editorRun.finish()
            if (isLocked) return@launch
            show(result, source)
        }
    }

    fun resetInput() {
        if (isLocked) return
        currentHints?.change(HintTarget.Input)
        inputField.setTextAndPlaceCursorAtEnd(activityInput.joinToString("\n"))
    }

    fun reset() {
        if (isLocked || editorRun.isRunning || server?.isRunning == true) return
        currentHints?.change(null, reset = true)
        server?.clearResult()
        editors.forEach { (number, state) -> state.setTextAndPlaceCursorAtEnd(lines[number - 1]) }
        inputField.setTextAndPlaceCursorAtEnd(activityInput.joinToString("\n"))
        run = null
        ran = null
        editorRun.clearResult()
        onAnswerChange(null)
    }

    fun work(): ActivityHintRequestWork {
        val source = readSource()
        val edits =
            editors
                .filter { (number, state) -> state.text.toString() != lines[number - 1] }
                .map { (number, state) ->
                    ActivityHintRequestWorkCodeEditsInner(number.toLong(), state.text.toString().take(MAX_HINT_TEXT))
                }
        val shown =
            shownRun?.let {
                ActivityHintRequestWorkCodeRun(
                    it.error?.message?.take(MAX_HINT_TEXT),
                    it.output.take(MAX_HINT_OUTPUT),
                    it.readLines?.toLong(),
                    it.stop.hintStop(),
                )
            }
        return ActivityHintRequestWork.ActivityHintRequestWorkCodeValue(
            ActivityHintRequestWorkCode(edits, source.input, ActivityHintRequestWorkCode.Kind.CODE, shown),
        )
    }

    if (server != null) {
        ActOn(server.result) { landed ->
            if (isLocked || server.result.value !== landed) return@ActOn
            show(landed.run, landed.source)
        }
    }

    LaunchedEffect(original, editors, inputField) {
        snapshotFlow { runKey(currentSource()) }.drop(1).collect { key ->
            if (!isLocked) editorRun.edit(key)
        }
    }
    editors.forEach { (number, state) ->
        key(number) {
            LaunchedEffect(state) {
                snapshotFlow { state.text.toString() }.drop(1).collect { currentHints?.change(HintTarget.Line, number) }
            }
        }
    }
    LaunchedEffect(inputField) {
        var before = inputLines(inputField.text.toString(), activityInput)
        snapshotFlow { inputField.text.toString() }.drop(1).collect { text ->
            currentHints?.editInput(before, text)
            before = inputLines(text, activityInput)
        }
    }

    val summary = rememberSpokenCode().runnerSummary(language.name, program.lines().size, expected?.withoutLastLineEnding())
    val issue = server?.issue?.value
    val runtimeFailed = runtime?.status == SandboxRuntimeStatus.Failed
    val problem =
        when {
            issue == ServerRunIssue.Offline -> RunProblem(stringResource(R.string.activities_code_run_offline, language.name), mine = false)
            issue == ServerRunIssue.Unavailable -> RunProblem(stringResource(R.string.activities_code_run_failed), mine = false)
            issue == ServerRunIssue.TooLong -> RunProblem(stringResource(R.string.activities_code_too_long), mine = true)
            runtimeFailed -> runtimeFailed(language.name)
            else -> null
        }
    val status = runStatus(isRunning, server?.phase ?: runtime?.status?.runPhase())
    val focus = hints?.focus.takeUnless { props.isChecked }
    // The run shown answers for the input it ran on, which a change since doesn't move into the comparison.
    val ranOwnInput = (ran?.input ?: input) != activityInput && !isExploring
    val revealed = props.answer.isRevealed
    val compared = shownRun?.takeIf { expected != null && !ranOwnInput && !isRunning && !revealed && it.stop == ProgramStop.Done }
    val outputMatches = remember(compared, expected) { compared?.let { sameOutput(it.output, fields.expectedOutput) } }
    val hint =
        remember(compared, fields) {
            if (compared != null && outputMatches == false) {
                runHint(fields.expectedOutput, compared.output, activityInput, compared.readLines, fields.mistakes)
            } else {
                null
            }
        }
    val note =
        when (hint) {
            is RunHint.Authored -> {
                hint.feedback
            }

            is RunHint.InputPartlyRead -> {
                stringResource(R.string.activities_code_hint_input_partly_read, hint.read, hint.count)
            }

            is RunHint.Message -> {
                stringResource(hint.resource, *hint.arguments.toTypedArray())
            }

            null -> {
                null
            }
        }

    ActivityCanvas(description = summary) {
        CodePanel(
            fields,
            language,
            program = if (showsSolution) fields.solution else program,
            ownProgram = program,
            errorLine = shownRun?.error?.line,
            isLocked = props.isLocked,
            showsSolution = showsSolution,
            marksYourLines = !isExploring,
            editors = if (showsSolution) solutionEditors else editors,
            focusedLine = focus?.takeIf { it.target == HintTarget.Line }?.index,
            onRun = ::runProgram,
        )
        if (activityInput.isNotEmpty()) {
            CodeRunnerInput(
                if (showsSolution) solutionInput else inputField,
                isLocked = props.isLocked,
                onReset = if (inputEdited && !showsSolution) ::resetInput else null,
                focusedLine = focus?.takeIf { it.target == HintTarget.Input }?.index,
            )
        }
        Box {
            val notice: @Composable (Limit) -> Unit = {
                LimitNotice(
                    it,
                    LimitSubject.Runs,
                    onCreateAccount = { props.navigator?.open(AppRoute.Login) },
                    onSubscribe = { props.navigator?.open(AppRoute.Subscription) },
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    actionSize = ButtonSize.Large,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SandboxRunBar(
                    hasRun = run != null,
                    isExploring = isExploring,
                    isLocked = props.isLocked,
                    isRunning = isRunning,
                    onRun = ::runProgram,
                    onReset = if (edited || inputEdited || run != null) ::reset else null,
                    canRun = limit == null,
                    onRetry =
                        when {
                            issue == ServerRunIssue.Offline || issue == ServerRunIssue.Unavailable -> ::runProgram
                            runtimeFailed -> runtime::retry
                            else -> null
                        },
                    primary = !isExploring,
                    hint =
                        hints?.let { model ->
                            {
                                HintButton(
                                    model,
                                    isChecked = props.isChecked,
                                    isRunning = isRunning,
                                    onHint = { model.ask(work()) },
                                    onSolution = { onComplete(revealedAnswer()) },
                                )
                            }
                        },
                    // A refusal that offers a way on takes Run's place, and stays once checked.
                    notice = limit?.takeIf { it.hasWayOn }?.let { shown -> { notice(shown) } },
                    solution = SolutionSwap(available = props.isChecked && !matches, showsSolution) { toggled = !toggled },
                )
                limit?.takeUnless { it.hasWayOn }?.let { notice(it) }
            }
            // The notice leaves as a short break ends, so TalkBack hears here that Run is back, outside the column's spacing.
            if (refusal is Limit.SlowDown) ActivityAnnouncement(if (limit == null) stringResource(R.string.limit_try_again_now) else "")
        }
        CodeRunnerOutput(
            expected?.withoutLastLineEnding(),
            language,
            run,
            matches = outputMatches,
            showsSolution = showsSolution,
            revealed = revealed,
            isStale = editorRun.isStale,
            staleNote = if (ran?.code == program) R.string.activities_code_changed_input else R.string.activities_code_changed_code,
            isForOwnInput = ranOwnInput,
            isRunning = isRunning,
            status = status,
            problem = problem,
        )
        HintNote(hints, note, props.isChecked, props.navigator)
    }
}

/** The hint request's caps on a line's text, an error and what a run printed (core's `activity-hint-contract`). */
private const val MAX_HINT_TEXT = 2000
private const val MAX_HINT_OUTPUT = 10_000

/** How a run ended, as the hint request says it; a run that never ran sends none. */
private fun ProgramStop.hintStop(): ActivityHintRequestWorkCodeRun.Stop? =
    when (this) {
        ProgramStop.Done -> ActivityHintRequestWorkCodeRun.Stop.DONE
        ProgramStop.Error -> ActivityHintRequestWorkCodeRun.Stop.ERROR
        ProgramStop.Timeout -> ActivityHintRequestWorkCodeRun.Stop.TIMEOUT
        ProgramStop.TooMuchOutput -> ActivityHintRequestWorkCodeRun.Stop.TOO_MUCH_OUTPUT
        ProgramStop.Unavailable -> null
    }

/**
 * Main's `CodeRunnerInput`: the lines the program reads, one per row, which Run feeds to it, in a field outlined like a
 * code line the learner edits. Its header holds Reset input's room, and once checked the outline goes but its room
 * stays, so nothing moves.
 */
@Composable
private fun CodeRunnerInput(
    state: TextFieldState,
    isLocked: Boolean,
    onReset: (() -> Unit)?,
    focusedLine: Int?,
) {
    val colors = MaterialTheme.colorScheme
    val label = stringResource(R.string.activities_code_input)
    val focus = remember { FocusRequester() }
    var focused by remember { mutableStateOf(false) }
    var layout by remember { mutableStateOf<(() -> TextLayoutResult?)?>(null) }
    val text = state.text.toString()
    val highlight = MaterialTheme.zoonk.vizHighlight
    val soft = MaterialTheme.zoonk.vizHighlightSoft
    Column(
        Modifier
            .fillMaxWidth()
            .codeField(colors, focused = false)
            // A tap anywhere in the box types in it, as its field's rows can be shorter than a finger.
            .pointerInput(isLocked) { if (!isLocked) detectTapGestures { focus.requestFocus() } }
            .padding(start = INPUT_FIELD_INSET, end = INPUT_FIELD_INSET * 2, bottom = 12.dp),
    ) {
        Row(Modifier.padding(start = INPUT_FIELD_INSET), verticalAlignment = Alignment.CenterVertically) {
            // The field says its own name, so TalkBack hears it once.
            Text(
                label,
                Modifier.weight(1f).clearAndSetSemantics {},
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium,
            )
            Box(if (onReset != null && !isLocked) Modifier else Modifier.holdsRoomOnly()) {
                TextButton(
                    onClick = { onReset?.invoke() },
                    leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                    edge = ButtonEdge.End,
                    size = ButtonSize.Small,
                ) {
                    Text(stringResource(R.string.activities_code_reset_input))
                }
            }
        }
        BasicTextField(
            state = state,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .then(if (isLocked) Modifier else Modifier.editableCode(focused))
                    .drawBehind {
                        val rows = layout?.invoke() ?: return@drawBehind
                        val span = lineSpan(text, focusedLine ?: return@drawBehind, rows) ?: return@drawBehind
                        val inset = 1.dp.toPx()
                        val pad = INPUT_FIELD_PADDING.toPx()
                        val top = if (span.first == 0) inset else pad + rows.getLineTop(span.first)
                        val bottom = if (span.last == rows.lineCount - 1) size.height - inset else pad + rows.getLineBottom(span.last)
                        val corner = CornerRadius(ZoonkRadius.md.toPx() - inset)
                        drawRoundRect(soft, Offset(inset, top), Size(size.width - inset * 2, bottom - top), corner)
                        drawRect(highlight, Offset(inset, top), Size(FOCUS_BAR.toPx(), bottom - top))
                    }.padding(horizontal = INPUT_FIELD_INSET, vertical = INPUT_FIELD_PADDING)
                    .focusRequester(focus)
                    .onFocusChanged { focused = it.isFocused }
                    .semantics { contentDescription = label },
            readOnly = isLocked,
            textStyle = MaterialTheme.zoonkType.code.copy(color = colors.onSurface),
            keyboardOptions = codeKeyboard,
            onTextLayout = { result -> layout = result },
            cursorBrush = SolidColor(colors.primary),
        )
    }
}

/** The visual rows the input's [line] (from 1) takes in [rows], wrapped or not. */
private fun lineSpan(
    text: String,
    line: Int,
    rows: TextLayoutResult,
): IntRange? {
    val lines = text.split("\n")
    if (line !in 1..lines.size) return null
    val start = lines.take(line - 1).sumOf { it.length + 1 }
    val end = start + lines[line - 1].length
    return rows.getLineForOffset(start)..rows.getLineForOffset(end)
}

/**
 * Half the box's inset: the field's outline reaches out to it on the start side, so its lines keep the label's edge,
 * and keeps the full inset on the end side, so it ends where the code's editable line does.
 */
private val INPUT_FIELD_INSET = 6.dp
private val INPUT_FIELD_PADDING = 10.dp
private val FOCUS_BAR = 3.dp

@Composable
private fun CodePanel(
    fields: TutorActivityCodeRunnerFields,
    language: ProgramLanguage,
    program: String,
    ownProgram: String,
    errorLine: Int?,
    isLocked: Boolean,
    showsSolution: Boolean,
    marksYourLines: Boolean,
    editors: Map<Int, TextFieldState>,
    focusedLine: Int?,
    onRun: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val lines = program.split("\n")
    val own = ownProgram.split("\n")
    val editable = fields.editableLines.map(Long::toInt).toSet()
    val scanner = rememberCodeScanner(language.id)
    val highlightedLines = remember(program, scanner) { highlightCode(program, scanner) }
    val style = MaterialTheme.zoonkType.code
    val digits = lines.size.toString().length
    // A checked box keeps the height it had, so nothing under it moves.
    var openHeight by remember { mutableIntStateOf(0) }
    val density = LocalDensity.current

    Column(
        Modifier
            .then(
                if (isLocked) {
                    Modifier.heightIn(min = with(density) { openHeight.toDp() })
                } else {
                    Modifier.onSizeChanged { openHeight = it.height }
                },
            ).fillMaxWidth()
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                fields.fileName ?: language.fileName ?: language.name,
                Modifier.padding(end = 12.dp),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium.copy(fontFamily = GeistMono),
            )
            if (marksYourLines) {
                // Main's "Edit line 2" goes once checked, keeping its room so the header doesn't move.
                Text(
                    pluralStringResource(
                        R.plurals.activities_code_edit_lines,
                        fields.editableLines.size,
                        formatList(fields.editableLines.map(Long::toString), currentLocale()),
                    ),
                    if (isLocked) Modifier.reservesRoom() else Modifier,
                    color = colors.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
        val spoken = rememberSpokenCode()
        val column = codeColumnWidth(style)
        val deepest = lines.maxOfOrNull(::codeIndent) ?: 0
        var editingLine by remember { mutableStateOf<Int?>(null) }
        CodeFrame(stringResource(R.string.activities_code_code), stopPerLine = true, holdsFields = !isLocked) { wraps ->
            lines.forEachIndexed { index, line ->
                val number = index + 1
                val isError = !showsSolution && errorLine == number
                val editor = editors[number]
                // The working code marks the lines it changed of the learner's; otherwise a hint marks the line it's about.
                val highlighted = if (showsSolution) number in editable && own.getOrNull(index) != line else focusedLine == number
                if (editor != null) {
                    // A checked line is plain code again, so its edit outline goes with the field.
                    val tone =
                        when {
                            isError -> CodeLineTone.Error
                            isLocked -> CodeLineTone.Plain
                            else -> CodeLineTone.Editable
                        }
                    CodeLine(
                        number,
                        digits,
                        tone = tone,
                        focused = editingLine == number && !isLocked,
                        highlighted = highlighted,
                        spoken = if (isLocked) spoken.line(line, number) else null,
                        style = style,
                    ) {
                        CodeLineField(
                            state = editor,
                            tokens = highlightedLines.getOrElse(index) { emptyList() },
                            label = stringResource(R.string.activities_code_line_yours, number),
                            readOnly = isLocked,
                            wraps = wraps,
                            onSubmit = onRun,
                            modifier =
                                Modifier.weight(1f).onFocusChanged {
                                    if (it.isFocused) {
                                        editingLine = number
                                    } else if (editingLine == number) {
                                        editingLine = null
                                    }
                                },
                            deepest = deepest,
                        )
                    }
                } else {
                    CodeLine(
                        number,
                        digits,
                        tone = if (isError) CodeLineTone.Error else CodeLineTone.Plain,
                        highlighted = highlighted,
                        spoken = spoken.line(line, number),
                        style = style,
                    ) {
                        Box(Modifier.weight(1f, fill = wraps), contentAlignment = Alignment.CenterStart) {
                            CodeLineText(
                                highlightedLines.getOrElse(index) { emptyList() },
                                wraps,
                                style = style,
                                column = column,
                                deepest = deepest,
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Main's `CodeRunnerOutput`: what the program printed, beside what it should print when it has a target, then why it stopped.
 * What a run is doing ([status]) takes the printed output's place, in its room, until the new one comes. The output keeps
 * its room with nothing in it beside the working code, which didn't print it, and after a solution revealed before any run.
 */
@Composable
private fun CodeRunnerOutput(
    expectedOutput: String?,
    language: ProgramLanguage,
    run: ProgramRun?,
    matches: Boolean?,
    showsSolution: Boolean,
    revealed: Boolean,
    isStale: Boolean,
    @StringRes staleNote: Int,
    isForOwnInput: Boolean,
    isRunning: Boolean,
    status: String?,
    problem: RunProblem?,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val hidesOutput = showsSolution || (revealed && run == null)
    val displayedOutput = run?.output?.withoutLastLineEnding()
    val difference =
        remember(matches, displayedOutput, expectedOutput) {
            if (matches == false && displayedOutput != null && expectedOutput != null) {
                firstOutputDifference(displayedOutput, expectedOutput)
            } else {
                null
            }
        }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val useColumns = with(LocalDensity.current) { REM.toDp() } * SIDE_BY_SIDE_REMS
        BoxWithConstraints(
            Modifier
                .fillMaxWidth()
                .clip(shape)
                .background(colors.surface)
                .border(1.dp, colors.outlineVariant, shape),
        ) {
            val sideBySide = expectedOutput != null && maxWidth >= useColumns
            val output: @Composable (Modifier) -> Unit = { modifier ->
                OutputCell(
                    stringResource(R.string.activities_code_output),
                    modifier.alpha(
                        if (isStale &&
                            run != null
                        ) {
                            STALE_ALPHA
                        } else {
                            1f
                        },
                    ),
                ) {
                    Box {
                        Box(if (status == null && !hidesOutput) Modifier else Modifier.reservesRoom()) {
                            PrintedOutput(
                                displayedOutput,
                                matches,
                                difference?.actual,
                            )
                        }
                        if (status != null) {
                            Text(
                                status,
                                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                                color = colors.onSurfaceVariant,
                                style = outputNoteStyle(),
                            )
                        }
                    }
                }
            }
            val expected: @Composable (Modifier) -> Unit = { modifier ->
                if (expectedOutput != null) {
                    OutputCell(stringResource(R.string.activities_code_expected), modifier) {
                        ProgramOutput(expectedOutput, underlined = difference?.expected)
                    }
                }
            }
            if (sideBySide) {
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                    output(Modifier.weight(1f))
                    VerticalDivider(Modifier.fillMaxHeight(), color = colors.outlineVariant)
                    expected(Modifier.weight(1f))
                }
            } else {
                Column(Modifier.fillMaxWidth()) {
                    output(Modifier.fillMaxWidth())
                    if (expectedOutput != null) HorizontalDivider(color = colors.outlineVariant)
                    expected(Modifier.fillMaxWidth())
                }
            }
        }

        val hidden = if (showsSolution) Modifier.reservesRoom() else Modifier
        // A run answers the note, which comes back only if the code or input changes again after it. Once the Solution
        // is revealed there's no Run or input reset to point at, so it keeps its room with nothing in it.
        val runNote =
            when {
                run == null || isRunning -> null
                isStale -> staleNote
                isForOwnInput -> R.string.activities_code_own_input
                else -> null
            }
        if (runNote != null) {
            Text(
                stringResource(runNote),
                if (revealed) Modifier.reservesRoom() else hidden,
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
        if (problem != null) RunFailure(AnnotatedString(problem.text), mine = problem.mine, modifier = hidden)
        if (run != null && !isStale && problem == null) StopNotice(language, run, hidden)
        if (run != null && run.errorOutput.isNotEmpty() && run.error?.line == null && !isStale) {
            Text(
                run.errorOutput,
                hidden
                    .fadingHorizontalScroll(rememberScrollState())
                    .semantics { liveRegion = LiveRegionMode.Polite },
                color = colors.onSurfaceVariant,
                softWrap = false,
                style = MaterialTheme.typography.bodySmall.copy(fontFamily = GeistMono),
            )
        }
    }
}

@Composable
private fun OutputCell(
    label: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    // The code box's inset, so both boxes start their words on one edge.
    Column(modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
        content()
    }
}

@Composable
private fun PrintedOutput(
    output: String?,
    matches: Boolean?,
    underlined: IntRange?,
) {
    val colors = MaterialTheme.colorScheme
    val live = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
    when {
        output == null -> {
            Text(
                stringResource(R.string.activities_code_run_to_see),
                live,
                color = colors.onSurfaceVariant,
                style = outputNoteStyle(),
            )
        }

        output.jsTrim().isEmpty() -> {
            Text(
                stringResource(R.string.activities_code_nothing_printed),
                live,
                color = colors.onSurfaceVariant,
                style = outputNoteStyle(),
            )
        }

        else -> {
            val tone =
                when (matches) {
                    null -> colors.onSurface
                    true -> colors.onTertiaryContainer
                    false -> colors.error
                }
            ProgramOutput(output, live, tone, underlined)
        }
    }
}

@Composable
private fun outputNoteStyle() = MaterialTheme.typography.bodyMedium.copy(lineHeight = MaterialTheme.zoonkType.code.lineHeight)

/** Main's `StopNotice`: the error and its line, or why the run was stopped. */
@Composable
private fun StopNotice(
    language: ProgramLanguage,
    run: ProgramRun,
    modifier: Modifier = Modifier,
) {
    val error = run.error
    val message =
        when {
            run.stop == ProgramStop.Error && error != null -> {
                val syntaxHint = language.id == SandboxLanguage.Python.id && hasPythonPunctuationHint(error.message)
                error.line?.let { lineError(it, error.message, syntaxHint) } ?: runText(error.message)
            }

            run.stop == ProgramStop.Timeout -> {
                AnnotatedString(
                    language.interpreter?.timeLimitSeconds?.let { pluralStringResource(R.plurals.activities_code_stopped_after, it, it) }
                        ?: stringResource(R.string.activities_code_took_too_long),
                )
            }

            run.stop == ProgramStop.TooMuchOutput -> {
                AnnotatedString(stringResource(R.string.activities_code_too_much_output))
            }

            else -> {
                return
            }
        }
    RunFailure(message, mine = true, modifier = modifier)
}

@Composable
private fun lineError(
    line: Int,
    message: String,
    syntaxHint: Boolean,
): AnnotatedString {
    val format = if (syntaxHint) R.string.activities_code_syntax_hint else R.string.activities_code_error_line
    val (before, after) = stringResource(format, line, ERROR_SLOT).split(ERROR_SLOT, limit = 2)
    return buildAnnotatedString {
        append(before)
        append(runText(message))
        append(after)
    }
}

private const val ERROR_SLOT = "\u0000"

/**
 * Main's 28rem: the width at which Output and Expected fit side by side, in units of the root text size, converted
 * small since Android scales large sizes in sp less than the text.
 */
private val REM = 16.sp
private const val SIDE_BY_SIDE_REMS = 28
