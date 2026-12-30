package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityBox
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ReportWork
import com.zoonk.android.feature.activities.ShownResult
import com.zoonk.android.feature.activities.SkipShown
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.jsonSaver
import com.zoonk.android.feature.activities.rememberMissSound
import com.zoonk.android.feature.activities.restoredWork
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.navigation.AppNavigator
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
import com.zoonk.android.ui.code.highlightCode
import com.zoonk.android.ui.code.rememberCodeScanner
import com.zoonk.android.ui.code.rememberSpokenCode
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ActivityHintRequestWork
import com.zoonk.api.models.ActivityHintRequestWorkCode
import com.zoonk.api.models.ActivityHintRequestWorkCodeEditsInner
import com.zoonk.api.models.ActivityHintRequestWorkCodeRun
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeRunnerFields
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCodeRunnerValue as CodeRunnerContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeRunnerFieldsMistakesInner as CodeRunnerMistake

val codeRunnerRenderer =
    ActivityRenderer(
        practice = PracticeTool(sandbox = true, saysMiss = true),
        canvas = { CodeRunnerActivity(it) },
    )

private val RunSaver = jsonSaver(sandboxJson, ProgramRun.serializer())

/**
 * Main's code runner: a program and the screen it prints on. The learner watches it run, then changes a line and runs it until it
 * prints what it should. A run that lands puts its lines there one after another, and only then is it judged ([isPrinting]), which
 * a rotation goes on with.
 */
@Composable
private fun CodeRunnerActivity(props: ActivityProps) {
    val fields = (props.content as CodeRunnerContent).value.fields
    val catalog = currentCodeLanguages()
    val language =
        remember(fields.language, props.codeLanguage, catalog) { ProgramLanguage.of(fields.language, props.codeLanguage, catalog) }
    val interpreter = language.interpreter
    val server = if (interpreter == null) codeRunModel("${props.stepId}:${props.preview}") else null
    val sandbox = LocalCodeSandbox.current
    val runtime = if (interpreter != null) rememberSandboxRuntime(sandbox, interpreter) else null
    val editorRun = rememberEditorRun()
    val scope = rememberCoroutineScope()
    val tracker = LocalEventTracker.current
    val lessonId = LocalExerciseHelp.current?.lessonId
    val onComplete by rememberUpdatedState(props.onComplete)
    // The program that's only watched runs too, on a screen that takes no answer.
    val isLocked by rememberUpdatedState(props.isLocked && !props.preview)
    val isExploring = props.isExploring
    val isWatched = props.preview || isExploring
    val expected = fields.expectedOutput.takeUnless { isWatched }
    val input = fields.input.orEmpty()
    val revealed = props.isChecked && props.answer.isRevealed
    val reopenedRight =
        rememberSaveable { props.isChecked && props.answer.output?.let { sameOutput(it, fields.expectedOutput) } == true }
    val original =
        when {
            isExploring || revealed -> fields.solution
            reopenedRight -> props.answer.source ?: fields.solution
            else -> fields.starterCode
        }
    val lines = original.lines()
    val edits = restoredWork("edits") { emptyMap<Int, String>() }
    val editors =
        if (props.preview) {
            emptyMap()
        } else {
            fields.editableLines.map(Long::toInt).filter { it in 1..lines.size }.associateWith { number ->
                key(revealed) { rememberTextFieldState(edits[number].takeUnless { revealed } ?: lines[number - 1]) }
            }
        }
    ReportWork("edits", editors.mapValues { it.value.text.toString() }.filter { (number, text) -> text != lines[number - 1] })
    var run by rememberSaveable(stateSaver = RunSaver) { mutableStateOf(props.answer.output?.let(ProgramRun::printed)) }
    var isPrinting by rememberSaveable { mutableStateOf(false) }

    fun currentSource() = RunSource(programWithEdits(original, editors.mapValues { it.value.text.toString() }), input)

    val program = currentSource().code
    // Run and Enter can retain a callback from an older composition.
    val readSource by rememberUpdatedState(newValue = { currentSource() })
    val refusal = (server?.issue?.value as? ServerRunIssue.Limited)?.limit
    val limit = liveLimit(refusal)
    // Enter in a line runs too, so a refusal that holds stops it as it stops Run.
    val refused by rememberUpdatedState(limit != null)
    val isRunning = (server?.isRunning ?: editorRun.isRunning) || isPrinting
    val running by rememberUpdatedState(isRunning)
    val hints =
        rememberSandboxHints(props.stepId, ExerciseTemplate.CodeRunner, isWatched, props.isChecked, props.isCorrect, isRunning)
    val practice by rememberUpdatedState(LocalPracticeHelp.current)
    val missSound by rememberUpdatedState(rememberMissSound())
    val currentHints by rememberUpdatedState(hints)
    val wasShown = props.shown?.isDone == true
    val shownRun = run.takeUnless { revealed || (editorRun.isStale && !isPrinting) }

    fun show(
        result: ProgramRun,
        source: RunSource,
    ) {
        run = result
        editorRun.showResult(runKey(source), runKey(readSource()))
        isPrinting = true
    }

    fun judge() {
        val result = run ?: return
        if (editorRun.isStale || expected == null || result.stop == ProgramStop.Unavailable) return
        val done = result.stop == ProgramStop.Done
        if (done && sameOutput(result.output, expected)) {
            lessonId?.let { tracker.track(AnalyticsEvent.ActivitySelfChecked(it, ExerciseTemplate.CodeRunner.id)) }
            onComplete(outputAnswer(result.output, result.runId, readSource().code))
            return
        }
        missSound()
        practice?.progress?.invoke(0, true)
        currentHints?.finish(error = !done, matches = if (done) matchingLines(expected, result.output) else emptySet())
    }
    val judgeNow by rememberUpdatedState { judge() }
    val still = animationsOff()
    LaunchedEffect(isPrinting) {
        if (!isPrinting) return@LaunchedEffect
        if (!still) delay(printTime(run?.output.orEmpty()))
        isPrinting = false
        if (!isLocked) judgeNow()
    }

    fun runProgram() {
        if (isLocked || refused || running) return
        val source = readSource()
        currentHints?.change(edited = false)
        if (server != null || interpreter == null) {
            server?.run(source, language.id)
            return
        }
        if (!editorRun.start()) return
        scope.launch {
            val result = sandbox.runProgram(source.code, interpreter, source.input)
            editorRun.finish()
            if (!isLocked) show(result, source)
        }
    }

    if (server != null) {
        ActOn(server.result) { landed ->
            if (isLocked || server.result.value !== landed) return@ActOn
            show(landed.run, landed.source)
        }
    }

    LaunchedEffect(original, editors.keys) {
        snapshotFlow { runKey(currentSource()) }.drop(1).collect { key ->
            if (isLocked) return@collect
            editorRun.edit(key)
            currentHints?.change()
        }
    }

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
    val retry =
        when {
            issue == ServerRunIssue.Offline || issue == ServerRunIssue.Unavailable -> ({ runProgram() })
            runtimeFailed -> ({ runtime.retry() })
            else -> null
        }
    val settled = shownRun?.takeUnless { isRunning || editorRun.isStale }
    val words = settled?.let { runWords(it, language, expected, input, fields.mistakes) }

    ActivityCanvas(
        description = rememberSpokenCode().runnerSummary(language.name, program.lines().size, expected?.withoutLastLineEnding()),
    ) {
        ProgramEditor(
            fields,
            language,
            program,
            errorLine = settled?.error?.line,
            isLocked = props.isLocked,
            showsSolution = revealed,
            editors = editors,
            focusedLine = hints?.focus?.takeIf { it.target == HintTarget.Line && !props.isChecked }?.index,
            onRun = { runProgram() },
        )
        if (input.isNotEmpty()) ProgramInput(input)
        if (isExploring) SandboxRunButton(hasRun = run != null, isRunning, canRun = limit == null, onRun = { runProgram() }, retry)
        ProgramScreen(
            // What the learner already watched it print is there before it runs again.
            lines = screenLines(expected, shownRun?.output ?: fields.expectedOutput.takeIf { wasShown && !isRunning }),
            isGoal = expected != null,
            isJudged = settled != null,
            isPrinting = isPrinting,
            room = if (isWatched) screenLines(fields.expectedOutput, null).size else 1,
            status = runStatus(isRunning && !isPrinting, server?.phase ?: runtime?.status?.runPhase()),
        )
        if (!props.isChecked) RunLimit(limit, refusal, props.navigator)
        problem?.let { RunFailure(AnnotatedString(it.text), mine = it.mine) }
        if (words != null && expected == null) words.line?.let { RunFailure(it, mine = true) }
    }

    if (props.phase == ActivityPhase.Answering) {
        // Watching goes on once it ran, or where it can't run now: only the work needs it to.
        val cannotRun = limit != null || problem != null
        val isOver = props.preview && (settled != null || cannotRun || (wasShown && !isRunning))
        if (!props.preview) BarResult(words)
        if (isOver && props.shown != null) {
            if (cannotRun) SkipShown(props.shown) else ShownResult(props.shown, word = null) { runProgram() }
        }
        if (!isOver && limit?.hasWayOn != true) SandboxRunAction(isRunning, canRun = limit == null, onRun = { runProgram() }, retry)
    }
    if (!props.preview) {
        SandboxHints(
            hints,
            props.isChecked,
            props.navigator,
            isRunning,
            work = {
                codeWork(
                    editors.mapValues { it.value.text.toString() }.filter { (number, text) -> text != lines[number - 1] },
                    input,
                    settled,
                )
            },
            onSolution = { onComplete(revealedAnswer()) },
        )
    }
}

/** A refused run's notice. It leaves as a short break ends, so TalkBack hears then that Run is back. */
@Composable
private fun RunLimit(
    limit: Limit?,
    refusal: Limit?,
    navigator: AppNavigator?,
) {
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
    if (refusal is Limit.SlowDown) ActivityAnnouncement(if (limit == null) stringResource(R.string.limit_try_again_now) else "")
}

/** The hint request's caps on a line's text, an error and what a run printed (core's `activity-hint-contract`). */
private const val MAX_HINT_TEXT = 2000
private const val MAX_HINT_OUTPUT = 10_000

private fun codeWork(
    edits: Map<Int, String>,
    input: List<String>,
    run: ProgramRun?,
): ActivityHintRequestWork =
    ActivityHintRequestWork.ActivityHintRequestWorkCodeValue(
        ActivityHintRequestWorkCode(
            edits.map { (number, text) -> ActivityHintRequestWorkCodeEditsInner(number.toLong(), text.take(MAX_HINT_TEXT)) },
            input,
            ActivityHintRequestWorkCode.Kind.CODE,
            run?.let {
                ActivityHintRequestWorkCodeRun(
                    it.error?.message?.take(MAX_HINT_TEXT),
                    it.output.take(MAX_HINT_OUTPUT),
                    it.readLines?.toLong(),
                    it.stop.hintStop(),
                )
            },
        ),
    )

private fun ProgramStop.hintStop(): ActivityHintRequestWorkCodeRun.Stop? =
    when (this) {
        ProgramStop.Done -> ActivityHintRequestWorkCodeRun.Stop.DONE
        ProgramStop.Error -> ActivityHintRequestWorkCodeRun.Stop.ERROR
        ProgramStop.Timeout -> ActivityHintRequestWorkCodeRun.Stop.TIMEOUT
        ProgramStop.TooMuchOutput -> ActivityHintRequestWorkCodeRun.Stop.TOO_MUCH_OUTPUT
        ProgramStop.Unavailable -> null
    }

/** What somebody using the program types: it's part of the case, so nothing here changes it. */
@Composable
private fun ProgramInput(lines: List<String>) {
    ActivityBox {
        Text(
            stringResource(R.string.activities_code_input),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
        )
        ProgramOutput(lines.joinToString("\n"))
    }
}

/** What a run that didn't come out right says: why it stopped, or the first thing it got wrong. */
@Composable
private fun runWords(
    run: ProgramRun,
    language: ProgramLanguage,
    expected: String?,
    input: List<String>,
    mistakes: List<CodeRunnerMistake>,
): ToolResult? {
    val line =
        stopText(language, run) ?: run.takeIf { it.stop == ProgramStop.Done && expected != null }?.let {
            when (val hint = runHint(expected.orEmpty(), it.output, input, it.readLines, mistakes)) {
                is RunHint.Authored -> AnnotatedString(hint.feedback)
                is RunHint.Message -> AnnotatedString(stringResource(hint.resource, *hint.arguments.toTypedArray()))
                null -> null
            }
        } ?: return null
    val printedNothing = run.stop == ProgramStop.Done && run.output.jsTrim().isEmpty()
    return ToolResult(word = if (printedNothing) stringResource(R.string.activities_code_nothing_printed) else null, line = line)
}

/** The program, with the lines the learner changes as fields. */
@Composable
private fun ProgramEditor(
    fields: PlayableLibraryStepActivityContentCodeRunnerFields,
    language: ProgramLanguage,
    program: String,
    errorLine: Int?,
    isLocked: Boolean,
    showsSolution: Boolean,
    editors: Map<Int, TextFieldState>,
    focusedLine: Int?,
    onRun: () -> Unit,
) {
    val lines = program.split("\n")
    val scanner = rememberCodeScanner(language.id)
    val highlightedLines = remember(program, scanner) { highlightCode(program, scanner) }
    val style = MaterialTheme.zoonkType.code
    val digits = lines.size.toString().length
    val spoken = rememberSpokenCode()
    val column = codeColumnWidth(style)
    val deepest = lines.maxOfOrNull(::codeIndent) ?: 0
    var editingLine by remember { mutableStateOf<Int?>(null) }

    ActivityBox {
        CodeFrame(stringResource(R.string.activities_code_code), stopPerLine = true, holdsFields = !isLocked) { wraps ->
            lines.forEachIndexed { index, line ->
                val number = index + 1
                val editor = editors[number]
                val canEdit = editor != null && !isLocked
                val tone =
                    when {
                        errorLine == number -> CodeLineTone.Error
                        canEdit -> CodeLineTone.Editable
                        else -> CodeLineTone.Plain
                    }
                CodeLine(
                    number,
                    digits,
                    tone = tone,
                    focused = canEdit && editingLine == number,
                    highlighted = if (showsSolution) editor != null else focusedLine == number,
                    spoken = if (canEdit) null else spoken.line(line, number),
                    style = style,
                ) {
                    val tokens = highlightedLines.getOrElse(index) { emptyList() }
                    if (editor == null) {
                        Box(Modifier.weight(1f, fill = wraps), contentAlignment = Alignment.CenterStart) {
                            CodeLineText(tokens, wraps, style = style, column = column, deepest = deepest)
                        }
                        return@CodeLine
                    }
                    // A line that was a field keeps the field's rows once checked, so nothing under it moves.
                    CodeLineField(
                        state = editor,
                        tokens = tokens,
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
                    // Over the end of the first line to change, which is where the caret goes.
                    if (canEdit && LocalShowsHand.current && number == editors.keys.first()) {
                        ToolHand(Modifier.align(Alignment.CenterVertically).offset(x = HAND_FROM_END, y = HAND_UP))
                    }
                }
            }
        }
    }
}

private val HAND_FROM_END = (-44).dp

/** High enough that the hand of a program one line long isn't cut by its box. */
private val HAND_UP = (-10).dp

/** Why a run stopped before its end. Null for one that finished. */
@Composable
private fun stopText(
    language: ProgramLanguage,
    run: ProgramRun,
): AnnotatedString? {
    val error = run.error
    return when {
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
            null
        }
    }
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
