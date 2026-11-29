package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.feature.activities.jsonSaver
import com.zoonk.android.feature.questions.itemLine
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.code.CodeFrame
import com.zoonk.android.ui.code.CodeLine
import com.zoonk.android.ui.code.CodeLineText
import com.zoonk.android.ui.code.CodeLineTone
import com.zoonk.android.ui.code.codeColumnWidth
import com.zoonk.android.ui.code.codeIndent
import com.zoonk.android.ui.code.currentCodeLanguages
import com.zoonk.android.ui.code.highlightCode
import com.zoonk.android.ui.code.rememberCodeScanner
import com.zoonk.android.ui.code.rememberSpokenCode
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOf16Fields
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.milliseconds
import com.zoonk.api.models.PlayableLibraryStepAnyOfContent.PlayableLibraryStepAnyOfContentOneOf16Value as CodeRunnerContent

val codeRunnerRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { CodeRunnerActivity(it) },
    )

private val RunSaver = jsonSaver(sandboxJson, ProgramRun.serializer())

@Composable
private fun CodeRunnerActivity(props: ActivityProps) {
    val fields = (props.content as CodeRunnerContent).value.fields
    val catalog = currentCodeLanguages()
    val language =
        remember(fields.language, props.codeLanguage, catalog) { ProgramLanguage.of(fields.language, props.codeLanguage, catalog) }
    val interpreter = language.interpreter
    // A step's language never changes, so these calls stay the same across recompositions.
    val server = if (interpreter == null) codeRunModel(props.stepId) else null
    val sandbox = LocalCodeSandbox.current
    val runtime = if (interpreter != null) rememberSandboxRuntime(sandbox, interpreter) else null
    val editorRun = rememberEditorRun()
    val scope = rememberCoroutineScope()
    val onAnswerChange by rememberUpdatedState(props.onAnswerChange)
    val isLocked by rememberUpdatedState(props.isLocked)
    val original = if (props.isExploring) fields.solution else fields.starterCode
    val lines = original.lines()
    val editors =
        fields.editableLines.map(Long::toInt).filter { it in 1..lines.size }.associateWith { number ->
            rememberTextFieldState(lines[number - 1])
        }
    var run by rememberSaveable(stateSaver = RunSaver) { mutableStateOf(props.answer.output?.let(ProgramRun::printed)) }

    fun currentProgram() = programWithEdits(original, editors.mapValues { it.value.text.toString() })

    val program = currentProgram()
    // Run and Enter can retain a callback from an older composition.
    val readProgram by rememberUpdatedState(newValue = { currentProgram() })
    val matches = run?.let { sameOutput(it.output, fields.expectedOutput) } == true
    val mistake = run?.takeUnless { matches || props.isExploring }?.let { mistakeFor(it.output, fields.mistakes)?.feedback }
    val refusal = (server?.issue?.value as? ServerRunIssue.Limited)?.limit
    val limit = liveLimit(refusal)
    // Enter in a line runs too, so a refusal that holds stops it as it stops Run.
    val refused by rememberUpdatedState(limit != null)

    fun settle(current: Boolean) {
        onAnswerChange(run?.takeIf { current && it.stop != ProgramStop.Unavailable }?.let { outputAnswer(it.output, it.runId) })
    }

    fun show(
        result: ProgramRun,
        code: String,
    ) {
        run = result
        settle(editorRun.showResult(code, readProgram()))
    }

    fun runProgram() {
        if (isLocked || refused) return
        if (server != null || interpreter == null) {
            server?.run(readProgram(), language.id)
            return
        }
        if (!editorRun.start()) return
        val code = readProgram()
        scope.launch {
            val result = sandbox.runProgram(code, interpreter)
            editorRun.finish()
            if (isLocked) return@launch
            show(result, code)
        }
    }

    if (server != null) {
        ActOn(server.result) { ran ->
            if (isLocked) return@ActOn
            show(ran.run, ran.code)
        }
    }

    LaunchedEffect(original, editors) {
        snapshotFlow { currentProgram() }.drop(1).collect { code ->
            if (!isLocked) settle(editorRun.edit(code))
        }
    }

    val expectedOutput = fields.expectedOutput.takeUnless { props.isExploring }
    val summary = rememberSpokenCode().runnerSummary(language.name, program.lines().size, expectedOutput)
    ActivityCanvas(description = summary) {
        CodePanel(
            fields,
            language,
            program,
            run,
            editorRun.isStale,
            props.isLocked,
            marksYourLines = !props.isExploring,
            editors = editors,
            onRun = ::runProgram,
        )
        CodeRunnerOutput(expectedOutput, language, run, matches, mistake, editorRun.isStale)
        if (!props.isChecked) {
            val onReset =
                if (program == original || props.isLocked) {
                    null
                } else {
                    { editors.forEach { (number, state) -> state.setTextAndPlaceCursorAtEnd(lines[number - 1]) } }
                }
            when {
                server != null -> {
                    ServerRunBar(
                        server,
                        language,
                        props.navigator,
                        refusal = refusal,
                        limit = limit,
                        hasRun = run != null,
                        isExploring = props.isExploring,
                        onRun = ::runProgram,
                        onReset = onReset,
                    )
                }

                runtime != null -> {
                    SandboxRunBar(
                        runtimeName = language.name,
                        runtime = runtime,
                        hasRun = run != null,
                        isExploring = props.isExploring,
                        isRunning = editorRun.isRunning,
                        onRun = ::runProgram,
                        onReset = onReset,
                    )
                }
            }
        }
    }
}

/**
 * The run bar for a language our servers run: no runtime to load, how far a run got once it takes a moment, and why the last
 * one didn't run with Try again in Run's place. Over Run, a program too long to run, which no Try again fixes, or a [limit]
 * the learner reached: its own way on (an account, Plus) takes Run's place, one without turns Run off, and a short break
 * turns it off until its wait ends, when Run comes back by itself. [refusal] is the limit as it arrived, [limit] while it holds.
 */
@Composable
private fun ServerRunBar(
    model: CodeRunModel,
    language: ProgramLanguage,
    navigator: AppNavigator?,
    refusal: Limit?,
    limit: Limit?,
    hasRun: Boolean,
    isExploring: Boolean,
    onRun: () -> Unit,
    onReset: (() -> Unit)?,
) {
    when (val issue = model.issue.value) {
        ServerRunIssue.Offline -> {
            RunFailed(stringResource(R.string.activities_code_run_offline, language.name), onTryAgain = onRun)
        }

        ServerRunIssue.Unavailable -> {
            RunFailed(stringResource(R.string.activities_code_run_failed), onTryAgain = onRun)
        }

        else -> {
            Box {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    // Only a shorter program runs, so Run stays for after the learner shortens it, with no Try again.
                    if (issue == ServerRunIssue.TooLong) {
                        RunFailure(AnnotatedString(stringResource(R.string.activities_code_too_long)), mine = true)
                    }
                    if (limit != null) {
                        LimitNotice(
                            limit,
                            LimitSubject.Runs,
                            onCreateAccount = { navigator?.open(AppRoute.Login) },
                            onSubscribe = { navigator?.open(AppRoute.Subscription) },
                            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                            actionSize = ButtonSize.Large,
                        )
                    }
                    if (limit?.hasWayOn != true) {
                        RunControls(
                            hasRun = hasRun,
                            isExploring = isExploring,
                            isRunning = model.isRunning,
                            onRun = onRun,
                            onReset = onReset,
                            canRun = limit == null,
                            status = phaseLine(model.isRunning, model.phase, language),
                        )
                    }
                }
                // The notice leaves as a short break ends, so TalkBack hears here that Run is back, outside the column's spacing.
                if (refusal is Limit.SlowDown) ActivityAnnouncement(if (limit == null) stringResource(R.string.limit_try_again_now) else "")
            }
        }
    }
}

/** How far a run got, once it has taken long enough to notice, so a quick one doesn't flash a line. */
@Composable
private fun phaseLine(
    isRunning: Boolean,
    phase: CodeRunPhase?,
    language: ProgramLanguage,
): String? {
    val slow by produceState(false, isRunning) {
        value = false
        if (isRunning) {
            delay(PHASE_DELAY)
            value = true
        }
    }
    if (!isRunning || !slow) return null

    return when (phase) {
        null, CodeRunPhase.Starting -> stringResource(R.string.activities_code_phase_starting, language.name)
        CodeRunPhase.Compiling -> stringResource(R.string.activities_code_phase_compiling)
        CodeRunPhase.Running -> stringResource(R.string.activities_code_phase_running)
    }
}

private val PHASE_DELAY = 400.milliseconds

@Composable
private fun CodePanel(
    fields: PlayableLibraryStepAnyOfContentOneOf16Fields,
    language: ProgramLanguage,
    program: String,
    run: ProgramRun?,
    isStale: Boolean,
    isLocked: Boolean,
    marksYourLines: Boolean,
    editors: Map<Int, TextFieldState>,
    onRun: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val editable = fields.editableLines.map(Long::toInt).toSet()
    val lines = program.split("\n")
    val scanner = rememberCodeScanner(language.id)
    val highlightedLines = remember(program, scanner) { highlightCode(program, scanner) }
    val style = MaterialTheme.zoonkType.codeField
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
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                fields.fileName ?: language.fileName ?: language.name,
                Modifier.weight(1f),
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
                    Modifier
                        .alpha(if (isLocked) 0f else 1f)
                        .then(if (isLocked) Modifier.clearAndSetSemantics {} else Modifier),
                    color = colors.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
        val spoken = rememberSpokenCode()
        val column = codeColumnWidth(style)
        val deepest = lines.maxOfOrNull(::codeIndent) ?: 0
        CodeFrame(stringResource(R.string.activities_code_code), stopPerLine = true, holdsFields = true) { wraps ->
            lines.forEachIndexed { index, line ->
                val number = index + 1
                val isError = errorLine == number
                if (number in editable) {
                    // A checked line is plain code again, so its edit outline goes with the field.
                    val tone =
                        when {
                            isError -> CodeLineTone.Error
                            isLocked -> CodeLineTone.Plain
                            else -> CodeLineTone.Editable
                        }
                    CodeLine(number, digits, tone = tone, spoken = if (isLocked) spoken.line(line, number) else null, style = style) {
                        CodeLineField(
                            state = editors.getValue(number),
                            scanner = scanner,
                            label = stringResource(R.string.activities_code_line_yours, number),
                            readOnly = isLocked,
                            wraps = wraps,
                            onSubmit = onRun,
                            modifier = Modifier.weight(1f),
                            deepest = deepest,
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
                        CodeLineText(
                            highlightedLines.getOrElse(index) { emptyList() },
                            wraps,
                            Modifier.weight(1f, fill = wraps),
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

/** Main's `CodeRunnerOutput`: what the program printed, beside what it should print when it has a target, then why it stopped. */
@Composable
private fun CodeRunnerOutput(
    expectedOutput: String?,
    language: ProgramLanguage,
    run: ProgramRun?,
    matches: Boolean,
    mistake: String?,
    isStale: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(
            Modifier
                .fillMaxWidth()
                .height(IntrinsicSize.Min)
                .clip(shape)
                .background(colors.surface)
                .border(1.dp, colors.outlineVariant, shape),
        ) {
            OutputCell(
                stringResource(R.string.activities_code_output),
                Modifier.weight(1f).alpha(
                    if (isStale &&
                        run != null
                    ) {
                        STALE_ALPHA
                    } else {
                        1f
                    },
                ),
            ) {
                PrintedOutput(run, matches, hasTarget = expectedOutput != null && !isStale)
            }
            if (expectedOutput != null) {
                VerticalDivider(Modifier.fillMaxHeight(), color = colors.outlineVariant)
                OutputCell(stringResource(R.string.activities_code_expected), Modifier.weight(1f)) {
                    OutputText(expectedOutput.trimEnd())
                }
            }
        }

        if (isStale && run != null) {
            Text(
                stringResource(R.string.activities_code_changed_code),
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
        if (run != null && !isStale) StopNotice(language, run)
        // An error that names its line is marked there and named above; the raw output is the only detail of one that doesn't.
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
        if (mistake != null && !isStale) NotQuite(mistake)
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
private fun OutputText(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = MaterialTheme.colorScheme.onSurface,
) {
    Text(
        text,
        modifier.fadingHorizontalScroll(rememberScrollState()),
        color = color,
        softWrap = false,
        style = MaterialTheme.typography.titleMedium.copy(fontFamily = GeistMono, fontWeight = FontWeight.SemiBold),
    )
}

@Composable
private fun PrintedOutput(
    run: ProgramRun?,
    matches: Boolean,
    hasTarget: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    val live = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
    when {
        run == null -> {
            Text(
                stringResource(R.string.activities_code_run_to_see),
                live,
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        run.output.isEmpty() -> {
            Text(
                stringResource(R.string.activities_code_nothing_printed),
                live,
                color = colors.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        else -> {
            val tone =
                when {
                    !hasTarget -> colors.onSurface
                    matches -> colors.onTertiaryContainer
                    else -> colors.error
                }
            OutputText(run.output.trimEnd(), live, tone)
        }
    }
}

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
                error.line?.let { lineError(it, error.message) } ?: runText(error.message)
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

/** "Line 4: " in our words, then the compiler's error in its own. */
@Composable
private fun lineError(
    line: Int,
    message: String,
): AnnotatedString {
    val (before, after) = stringResource(R.string.activities_code_error_line, line, ERROR_SLOT).split(ERROR_SLOT, limit = 2)
    return buildAnnotatedString {
        append(before)
        append(runText(message))
        append(after)
    }
}

/** Where a translation puts the error, found again once the line's words are filled in. */
private const val ERROR_SLOT = "\u0000"

@Composable
private fun NotQuite(mistake: String) {
    val style = MaterialTheme.typography.bodyMedium
    Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        LineMarker(
            style,
        ) { Icon(painterResource(R.drawable.ic_cancel), null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.error) }
        // Main's `NotQuiteLead`: the lead starts the feedback's own line.
        val lead = stringResource(R.string.activities_code_not_quite)
        val why = itemLine(mistake)
        val line =
            buildAnnotatedString {
                withStyle(SpanStyle(color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.SemiBold)) { append(lead) }
                append(" ")
                append(why.text)
            }
        RichTextLine(SpokenText(line, why.spoken?.let { "$lead $it" }), Modifier, style)
    }
}
