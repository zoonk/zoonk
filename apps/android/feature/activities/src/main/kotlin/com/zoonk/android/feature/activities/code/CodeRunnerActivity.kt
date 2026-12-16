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
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.jsonSaver
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.code.CodeFrame
import com.zoonk.android.ui.code.CodeLine
import com.zoonk.android.ui.code.CodeLineText
import com.zoonk.android.ui.code.CodeLineTone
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
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeRunnerFields
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCodeRunnerValue as CodeRunnerContent

val codeRunnerRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { CodeRunnerActivity(it) },
    )

private val RunSaver = jsonSaver(sandboxJson, ProgramRun.serializer())

private val SourceSaver = jsonSaver(sandboxJson, RunSource.serializer())

@Composable
private fun CodeRunnerActivity(props: ActivityProps) {
    val fields = (props.content as CodeRunnerContent).value.fields
    val catalog = currentCodeLanguages()
    val language =
        remember(fields.language, props.codeLanguage, catalog) { ProgramLanguage.of(fields.language, props.codeLanguage, catalog) }
    val interpreter = language.interpreter
    val server = if (interpreter == null) codeRunModel(props.stepId) else null
    val sandbox = LocalCodeSandbox.current
    val runtime = if (interpreter != null) rememberSandboxRuntime(sandbox, interpreter) else null
    val editorRun = rememberEditorRun()
    val scope = rememberCoroutineScope()
    val onAnswerChange by rememberUpdatedState(props.onAnswerChange)
    val isLocked by rememberUpdatedState(props.isLocked)
    val isChecked by rememberUpdatedState(props.isChecked)
    // A right answer opened again keeps only its output, so the program that prints it is the solution, as main's
    // is; one checked in this visit keeps the learner's own lines.
    val reopenedRight =
        rememberSaveable { props.isChecked && props.answer.output?.let { sameOutput(it, fields.expectedOutput) } == true }
    val original = if (props.isExploring || reopenedRight) fields.solution else fields.starterCode
    val lines = original.lines()
    val editors =
        fields.editableLines.map(Long::toInt).filter { it in 1..lines.size }.associateWith { number ->
            rememberTextFieldState(lines[number - 1])
        }
    val activityInput = fields.input.orEmpty()
    val inputField = rememberTextFieldState(activityInput.joinToString("\n"))
    var run by rememberSaveable(stateSaver = RunSaver) { mutableStateOf(props.answer.output?.let(ProgramRun::printed)) }
    // What the shown run ran; null for an answer opened again, which ran the activity's own input.
    var ran by rememberSaveable(stateSaver = SourceSaver) { mutableStateOf<RunSource?>(null) }
    var showsSolution by rememberSaveable { mutableStateOf(false) }

    fun currentProgram() = programWithEdits(original, editors.mapValues { it.value.text.toString() })

    fun currentInput() = if (isChecked) activityInput else inputLines(inputField.text.toString(), activityInput)

    fun currentSource() = RunSource(currentProgram(), currentInput())

    val program = currentProgram()
    // Run and Enter can retain a callback from an older composition.
    val readSource by rememberUpdatedState(newValue = { currentSource() })
    val inputEdited = currentInput() != activityInput
    // A run on the learner's own input can't print the expected output, so it's shown as it is.
    val onOwnInput = inputEdited && !props.isExploring
    val matches = !onOwnInput && run?.let { sameOutput(it.output, fields.expectedOutput) } == true
    // An authored hint still describes the run on the screen once a miss is checked, so it stays.
    val comparesOutput = !props.isExploring && !matches && !onOwnInput && !editorRun.isStale && run?.stop == ProgramStop.Done
    val needsHint = comparesOutput && !props.isChecked
    val mistake = run?.takeIf { comparesOutput }?.let { mistakeFor(it.output, fields.mistakes)?.feedback }
    val displayedOutput = run?.output?.withoutLastLineEnding()
    val expectedOutput = fields.expectedOutput.withoutLastLineEnding().takeUnless { props.isExploring }
    val difference =
        remember(needsHint, mistake, displayedOutput, expectedOutput) {
            if (needsHint && mistake == null && displayedOutput != null && expectedOutput != null) {
                firstOutputDifference(displayedOutput, expectedOutput)
            } else {
                null
            }
        }
    val refusal = (server?.issue?.value as? ServerRunIssue.Limited)?.limit
    val limit = liveLimit(refusal)
    // Enter in a line runs too, so a refusal that holds stops it as it stops Run.
    val refused by rememberUpdatedState(limit != null)

    // Only a run on the activity's own input prints what it asks for, so only that one answers.
    fun settle(current: Boolean) {
        val answers = current && readSource().input == activityInput
        onAnswerChange(run?.takeIf { answers && it.stop != ProgramStop.Unavailable }?.let { outputAnswer(it.output, it.runId) })
    }

    fun show(
        result: ProgramRun,
        source: RunSource,
    ) {
        run = result
        ran = source
        settle(editorRun.showResult(runKey(source), runKey(readSource())))
    }

    fun runProgram() {
        if (isLocked || refused) return
        val source = readSource()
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
        inputField.setTextAndPlaceCursorAtEnd(activityInput.joinToString("\n"))
    }

    fun reset() {
        if (isLocked || editorRun.isRunning || server?.isRunning == true) return
        server?.clearResult()
        editors.forEach { (number, state) -> state.setTextAndPlaceCursorAtEnd(lines[number - 1]) }
        resetInput()
        run = null
        ran = null
        editorRun.clearResult()
        onAnswerChange(null)
    }

    fun check() {
        if (isLocked || props.isExploring || run == null || run?.stop == ProgramStop.Unavailable) return
        val onCheck = props.onCheck ?: return
        val source = readSource()
        val current = editorRun.edit(runKey(source))
        settle(current)
        if (current && source.input == activityInput) onCheck()
    }

    if (server != null) {
        ActOn(server.result) { landed ->
            if (isLocked || server.result.value !== landed) return@ActOn
            show(landed.run, landed.source)
        }
    }

    LaunchedEffect(original, editors, inputField) {
        snapshotFlow { runKey(currentSource()) }.drop(1).collect { key ->
            if (!isLocked) settle(editorRun.edit(key))
        }
    }

    val summary = rememberSpokenCode().runnerSummary(language.name, program.lines().size, expectedOutput)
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
    val isRunning = server?.isRunning ?: editorRun.isRunning
    val status = runStatus(isRunning, server?.phase ?: runtime?.status?.runPhase())
    val canRevealSolution = props.isChecked && props.isCorrect == false
    val showsWorkingCode = canRevealSolution && showsSolution

    ActivityCanvas(description = summary) {
        CodePanel(
            fields,
            language,
            if (showsWorkingCode) fields.solution else program,
            if (showsWorkingCode) null else run,
            editorRun.isStale,
            props.isLocked,
            marksYourLines = !props.isExploring,
            editors = if (showsWorkingCode) emptyMap() else editors,
            reservedEditorRows = if (showsWorkingCode) editors.keys else emptySet(),
            onRun = ::runProgram,
            onCheck = ::check,
        )
        if (activityInput.isNotEmpty()) {
            CodeRunnerInput(inputField, isLocked = props.isLocked, onReset = if (inputEdited) ::resetInput else null)
        }
        Box {
            val runBar: @Composable (Boolean) -> Unit = { locked ->
                SandboxRunBar(
                    hasRun = run != null,
                    isExploring = props.isExploring,
                    isLocked = locked,
                    isRunning = isRunning,
                    onRun = ::runProgram,
                    onReset = if (program == original && run == null && !inputEdited) null else ::reset,
                    canRun = limit == null,
                    onRetry =
                        when {
                            issue == ServerRunIssue.Offline || issue == ServerRunIssue.Unavailable -> ::runProgram
                            runtimeFailed -> runtime::retry
                            else -> null
                        },
                    swap =
                        if (props.isExploring) {
                            null
                        } else {
                            { SolutionToggle(showsWorkingCode, enabled = canRevealSolution) { showsSolution = !showsSolution } }
                        },
                    isSwapped = canRevealSolution,
                )
            }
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
            if (limit?.hasWayOn == true) {
                // A refusal that offers a way on takes Run's place, in room that holds the bar too: the notice stays once
                // checked, and a miss brings the bar back for the working code, so the check moves nothing under them.
                val showsBar = canRevealSolution
                Box {
                    Box(if (showsBar) Modifier else Modifier.holdsRoomOnly()) { runBar(props.isLocked || !showsBar) }
                    Box(if (showsBar) Modifier.holdsRoomOnly() else Modifier) { notice(limit) }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    runBar(props.isLocked)
                    limit?.let { notice(it) }
                }
            }
            // The notice leaves as a short break ends, so TalkBack hears here that Run is back, outside the column's spacing.
            if (refusal is Limit.SlowDown) ActivityAnnouncement(if (limit == null) stringResource(R.string.limit_try_again_now) else "")
        }
        CodeRunnerOutput(
            expectedOutput,
            displayedOutput,
            language,
            run,
            matches,
            mistake,
            difference,
            editorRun.isStale,
            // A run answers the note, which says what changed since it.
            if (ran?.code == program) R.string.activities_code_changed_input else R.string.activities_code_changed_code,
            onOwnInput,
            isRunning,
            status,
            problem,
        )
    }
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
) {
    val colors = MaterialTheme.colorScheme
    val label = stringResource(R.string.activities_code_input)
    val focus = remember { FocusRequester() }
    var focused by remember { mutableStateOf(false) }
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
                    .padding(horizontal = INPUT_FIELD_INSET, vertical = 10.dp)
                    .focusRequester(focus)
                    .onFocusChanged { focused = it.isFocused }
                    .semantics { contentDescription = label },
            readOnly = isLocked,
            textStyle = MaterialTheme.zoonkType.code.copy(color = colors.onSurface),
            keyboardOptions = codeKeyboard,
            cursorBrush = SolidColor(colors.primary),
        )
    }
}

/**
 * Half the box's inset: the field's outline reaches out to it on the start side, so its lines keep the label's edge,
 * and keeps the full inset on the end side, so it ends where the code's editable line does.
 */
private val INPUT_FIELD_INSET = 6.dp

/** Start over's place after a miss, holding the room of both its labels so switching never changes its height. */
@Composable
private fun SolutionToggle(
    showsWorkingCode: Boolean,
    enabled: Boolean,
    onToggle: () -> Unit,
) {
    OutlinedButton(
        onClick = onToggle,
        enabled = enabled,
        leadingIcon = { ButtonIcon(R.drawable.ic_code) },
        size = ButtonSize.Large,
    ) {
        Box(contentAlignment = Alignment.CenterStart) {
            Text(stringResource(R.string.activities_code_show_working), if (showsWorkingCode) Modifier.reservesRoom() else Modifier)
            Text(stringResource(R.string.activities_code_show_yours), if (showsWorkingCode) Modifier else Modifier.reservesRoom())
        }
    }
}

@Composable
private fun CodePanel(
    fields: PlayableLibraryStepActivityContentCodeRunnerFields,
    language: ProgramLanguage,
    program: String,
    run: ProgramRun?,
    isStale: Boolean,
    isLocked: Boolean,
    marksYourLines: Boolean,
    editors: Map<Int, TextFieldState>,
    reservedEditorRows: Set<Int>,
    onRun: () -> Unit,
    onCheck: (() -> Unit)?,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val lines = program.split("\n")
    val scanner = rememberCodeScanner(language.id)
    val highlightedLines = remember(program, scanner) { highlightCode(program, scanner) }
    val style = MaterialTheme.zoonkType.code
    val digits = lines.size.toString().length
    val errorLine = run?.error?.line?.takeUnless { isStale }

    Column(
        Modifier
            .fillMaxWidth()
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
        var focusedLine by remember { mutableStateOf<Int?>(null) }
        CodeFrame(stringResource(R.string.activities_code_code), stopPerLine = true, holdsFields = !isLocked) { wraps ->
            lines.forEachIndexed { index, line ->
                val number = index + 1
                val isError = errorLine == number
                val editor = editors[number]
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
                        focused = focusedLine == number && !isLocked,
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
                                        focusedLine = number
                                    } else if (focusedLine == number) {
                                        focusedLine = null
                                    }
                                },
                            deepest = deepest,
                            onCheck = onCheck,
                        )
                    }
                } else {
                    CodeLine(
                        number,
                        digits,
                        tone = if (isError) CodeLineTone.Error else CodeLineTone.Plain,
                        spoken = spoken.line(line, number),
                        style = style,
                    ) {
                        val rowHeight = if (number in reservedEditorRows) CODE_FIELD_TOUCH_HEIGHT else 0.dp
                        Box(Modifier.weight(1f, fill = wraps).heightIn(min = rowHeight), contentAlignment = Alignment.CenterStart) {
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
 * What a run is doing ([status]) takes the printed output's place, in its room, until the new one comes.
 */
@Composable
private fun CodeRunnerOutput(
    expectedOutput: String?,
    displayedOutput: String?,
    language: ProgramLanguage,
    run: ProgramRun?,
    matches: Boolean,
    mistake: String?,
    difference: OutputDifference?,
    isStale: Boolean,
    @StringRes staleNote: Int,
    isForOwnInput: Boolean,
    isRunning: Boolean,
    status: String?,
    problem: RunProblem?,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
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
                        Box(if (status == null) Modifier else Modifier.reservesRoom()) {
                            PrintedOutput(
                                displayedOutput,
                                matches,
                                expectedOutput != null && !isStale && !isForOwnInput,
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

        // A run answers the note, which comes back only if the code or input changes again after it.
        if (isStale && run != null && !isRunning) {
            Text(stringResource(staleNote), color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
        if (isForOwnInput && run != null && !isStale && !isRunning) {
            Text(
                stringResource(R.string.activities_code_own_input),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
        if (problem != null) RunFailure(AnnotatedString(problem.text), mine = problem.mine)
        if (run != null && !isStale && problem == null) StopNotice(language, run)
        if (run != null && run.errorOutput.isNotEmpty() && run.error?.line == null && !isStale) {
            Text(
                run.errorOutput,
                Modifier
                    .fadingHorizontalScroll(rememberScrollState())
                    .semantics { liveRegion = LiveRegionMode.Polite },
                color = colors.onSurfaceVariant,
                softWrap = false,
                style = MaterialTheme.typography.bodySmall.copy(fontFamily = GeistMono),
            )
        }
        if (mistake != null) {
            val style = MaterialTheme.typography.bodyMedium.copy(color = colors.onSurfaceVariant)
            RichTextLine(itemLine(mistake), Modifier, style)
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
    matches: Boolean,
    hasTarget: Boolean,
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
                when {
                    !hasTarget -> colors.onSurface
                    matches -> colors.onTertiaryContainer
                    else -> colors.error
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
    RunFailure(message, mine = true)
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

/** Holds a control's room without placing it, so nothing in it is drawn, pressed, focused or heard. */
private fun Modifier.holdsRoomOnly(): Modifier =
    reservesRoom().layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height) {}
    }
