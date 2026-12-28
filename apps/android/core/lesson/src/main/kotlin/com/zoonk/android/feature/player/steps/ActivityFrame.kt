package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.CanvasQuestion
import com.zoonk.android.feature.activities.LocalActivityNote
import com.zoonk.android.feature.activities.LocalCanvasQuestion
import com.zoonk.android.feature.activities.LocalIsWatched
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.LocalPracticeWork
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.LocalToolBar
import com.zoonk.android.feature.activities.PracticeHints
import com.zoonk.android.feature.activities.PracticeWork
import com.zoonk.android.feature.activities.answersOnTouch
import com.zoonk.android.feature.activities.askedQuestion
import com.zoonk.android.feature.activities.chartReaderRenderer
import com.zoonk.android.feature.activities.choiceAnswer
import com.zoonk.android.feature.activities.choiceId
import com.zoonk.android.feature.activities.code.codeRunnerRenderer
import com.zoonk.android.feature.activities.code.codeTracerRenderer
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.code.patternTesterRenderer
import com.zoonk.android.feature.activities.code.sqlPlaygroundRenderer
import com.zoonk.android.feature.activities.findErrorRenderer
import com.zoonk.android.feature.activities.isHandsOn
import com.zoonk.android.feature.activities.math.formulaModelRenderer
import com.zoonk.android.feature.activities.music.keyboardFretboardRenderer
import com.zoonk.android.feature.activities.music.notationPlayerRenderer
import com.zoonk.android.feature.activities.music.rhythmTapperRenderer
import com.zoonk.android.feature.activities.numericAnswer
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.patternTableRenderer
import com.zoonk.android.feature.activities.play.PLAY
import com.zoonk.android.feature.activities.play.canDrawFrom
import com.zoonk.android.feature.activities.play.playRenderer
import com.zoonk.android.feature.activities.problem
import com.zoonk.android.feature.activities.reasoning.mapExplorerRenderer
import com.zoonk.android.feature.activities.rememberPracticeHelp
import com.zoonk.android.feature.activities.shortWritingRenderer
import com.zoonk.android.feature.activities.sorting.categorizeRenderer
import com.zoonk.android.feature.activities.sorting.matchPairsRenderer
import com.zoonk.android.feature.activities.sorting.processOrderRenderer
import com.zoonk.android.feature.activities.sorting.timelineRenderer
import com.zoonk.android.feature.activities.usesControls
import com.zoonk.android.feature.activities.workedAnswer
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.exploration
import com.zoonk.android.feature.player.engine.isRequiredPictureDrawing
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityFrame
import com.zoonk.android.feature.player.model.ActivityTolerance
import com.zoonk.android.feature.player.model.ExploredActivity
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.NumericCheck
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerMark
import com.zoonk.android.feature.questions.NumericAnswerField
import com.zoonk.android.feature.questions.NumericEntry
import com.zoonk.android.feature.questions.NumericUnit
import com.zoonk.android.feature.questions.spokenItemLine
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.ui.components.DataNote
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LimitNavigator
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.unitBeforeNumber
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.exactFractionDigitsFor
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichBlock
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.parseRichBlocks
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpectedFormulaTolerance
import com.zoonk.api.models.ActivityRoundedAnswer
import kotlin.math.abs
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.ActivityData.ActivityDataIsExampleTrueValue as ExampleDataValue
import com.zoonk.api.models.ActivityData.ActivityDataSourceValue as SourcedDataValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/** The one place a template gets its renderer. */
val activityRenderers: Map<String, ActivityRenderer> =
    mapOf(
        "categorize" to categorizeRenderer,
        "chartReader" to chartReaderRenderer,
        "codeRunner" to codeRunnerRenderer,
        "codeTracer" to codeTracerRenderer,
        "findError" to findErrorRenderer,
        "formulaModel" to formulaModelRenderer,
        "keyboardFretboard" to keyboardFretboardRenderer,
        "mapExplorer" to mapExplorerRenderer,
        "matchPairs" to matchPairsRenderer,
        "notationPlayer" to notationPlayerRenderer,
        "patternTable" to patternTableRenderer,
        "patternTester" to patternTesterRenderer,
        PLAY to playRenderer,
        "processOrder" to processOrderRenderer,
        "rhythmTapper" to rhythmTapperRenderer,
        "sqlPlayground" to sqlPlaygroundRenderer,
        "sketch" to com.zoonk.android.feature.activities.sketchRenderer,
        "shortWriting" to shortWritingRenderer,
        "speak" to
            ActivityRenderer(canvas = {
                androidx.compose.material3.Text(
                    (it.content as com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSpeakValue)
                        .value.fields.situation,
                )
            }),
        "timeline" to timelineRenderer,
    )

internal val ActivityFrame.renderer: ActivityRenderer?
    get() = if (hasSupportedCanvas) activityRenderers[template] else null

/** A question about a picture this build can't draw can't be answered, whatever its check. */
val StepContent.Activity.isPlayable: Boolean
    get() = frame.renderer != null && frame.canDrawFrom(score)

/** The question is about what the canvas shows, so the two sit side by side on a spread. */
internal val ActivityFrame.asksAboutCanvas: Boolean
    get() = practice == null && check !is InteractionCheckValue

/**
 * Main's `ActivityStep`: the problem and the one line that asks for something, the picture, the check and the template's canvas,
 * then its own feedback. A practice that's shown first plays on this screen before it's the learner's turn ([bridge]).
 */
@Composable
internal fun ActivityView(
    step: LessonStep,
    content: StepContent.Activity,
    answer: LessonAnswer?,
    result: StepResult?,
    state: LessonPlayerState,
    actions: StepActions,
    navigator: LimitNavigator,
    part: StepPart,
) {
    val frame = content.frame
    val renderer = frame.renderer
    val phase = if (result == null) ActivityPhase.Answering else ActivityPhase.Checked
    val practice = frame.practice
    val preview = state.bridge
    val isWatched = preview && frame.isHandsOn
    val missed = state.missedTry != null && frame.isHandsOn
    val showsDebrief = result != null && (!state.notebook || !result.checked)
    val given = if (preview) null else (answer as? LessonAnswer.Activity)?.answer
    val solution = practice != null && given.isRevealed && result != null
    val activityAnswer = if (solution) result.expected.workedAnswer(content) ?: given else given
    val help = if (part.showsTurn) rememberPracticeHelp(state, actions) else null
    val locked = preview || state.phase != LessonPhase.Playing || step.isRequiredPictureDrawing
    val onAnswerChange = { next: ActivityAnswer? -> if (!locked) actions.select(next?.let(LessonAnswer::Activity)) }
    val onComplete = { done: ActivityAnswer ->
        onAnswerChange(done)
        if (!locked) actions.check()
    }
    // In the notebook a try counts, so there the learner still presses Check.
    val checksOnTouch = content.answersOnTouch && !state.notebook
    val pickByKey by rememberUpdatedState { next: LessonAnswer? -> if (next is LessonAnswer.Activity) onComplete(next.answer) }
    DisposableEffect(actions, checksOnTouch, locked) {
        if (checksOnTouch && !locked) actions.takeKeyPicks { pickByKey(it) }
        onDispose { if (checksOnTouch && !locked) actions.takeKeyPicks(null) }
    }
    val rounded = content.roundedAnswer
    val asked =
        frame.askedQuestion ?: (frame.check as? NumericCheckValue)?.value?.question?.takeIf {
            renderer?.numericQuestionAsTitle?.invoke(content.content) == true
        }
    val check: @Composable () -> Unit = {
        if (!frame.usesControls) {
            ActivityCheckArea(
                frame.check,
                activityAnswer,
                phase,
                locked,
                onAnswerChange,
                rounded,
                content.minTolerance,
                result?.isCorrect?.takeUnless { solution },
                actions::check,
                questionAlreadyShown = asked != null,
                missed = missed,
                onChoose = { next -> if (next != null && checksOnTouch) onComplete(next) else onAnswerChange(next) },
            )
        }
    }
    val canvasAsksFirst = renderer != null && remember(content.content) { renderer.asksFirst(content.content) }
    val canvasAsks =
        canvasAsksFirst && result == null && (LocalCanvasQuestion.current?.value ?: CanvasQuestion.Ready) != CanvasQuestion.Ready
    val props =
        ActivityProps(
            content.content,
            activityAnswer,
            result?.expected,
            result?.isCorrect?.takeUnless { solution },
            phase,
            locked,
            onAnswerChange,
            actions.cantListen,
            { if (!preview) actions.setCantListen(it) },
            content.baseMap,
            { if (!preview) actions.takeNumberKeys(it) },
            rounded,
            onComplete = onComplete,
            preview = preview,
            showsDebrief = showsDebrief,
            stepId = step.id,
            step = step,
            navigator = navigator,
            codeLanguage = content.codeLanguage,
            readings = result?.readings,
            score = content.score,
            missed = missed,
            checksOnTouch = checksOnTouch,
        )

    // Leaving a drawing for later is off the way to the work, so it waits in the screen's menu.
    if (part.showsTurn && !preview && !state.notebook && frame.template == "sketch" && phase == ActivityPhase.Answering) {
        StepMenuOption(R.drawable.ic_schedule, stringResource(R.string.player_not_now_action)) { actions.deferPractice(step.id) }
    }

    // On a spread, a canvas the question asks about sits under its prompt; an interaction's canvas is the answer, so it stays
    // with the learner's turn.
    val canvasOnScreen = part != StepPart.Whole && frame.asksAboutCanvas
    var touched by rememberSaveable(step.id, state.round(step.id), preview) { mutableStateOf(false) }
    // A try made from the bar is a touch too.
    val hasTried = LocalToolBar.current?.result != null
    LaunchedEffect(hasTried) { if (hasTried) touched = true }
    val showsHand =
        frame.isHandsOn && !preview && !touched && !locked && phase == ActivityPhase.Answering && activityAnswer == null &&
            state.practiceWork.isEmpty()
    val canvas: @Composable () -> Unit = {
        renderer?.let {
            ActivityPanelNote(frame) {
                key(preview, solution) {
                    val work =
                        if (practice == null || preview || solution || result != null) {
                            null
                        } else {
                            PracticeWork(state.practiceWork) { name, value ->
                                if (!locked) actions.editPractice(step.id, name, value)
                            }
                        }
                    CompositionLocalProvider(
                        LocalPracticeHelp provides help,
                        LocalPracticeWork provides work,
                        LocalIsWatched provides isWatched,
                        LocalShowsHand provides showsHand,
                    ) {
                        Column(
                            Modifier.whenTouched("${step.id}:${state.round(step.id)}") { if (!preview) touched = true },
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) { it.canvas(props) }
                    }
                }
            }
        }
    }

    QuestionScene {
        if (part.showsScreen) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val problem = if (state.notebook && !showsDebrief) content.problem ?: practice?.bridge?.text else content.problem
                val title =
                    when {
                        preview && practice != null -> practice.bridge.title
                        solution -> stringResource(R.string.activities_code_solution)
                        step.exploration && result != null -> renderer?.practice?.title?.invoke(props) ?: frame.prompt
                        canvasAsks -> frame.prompt
                        else -> asked ?: frame.prompt
                    }
                if (preview && practice != null) {
                    if (!isWatched) Eyebrow(stringResource(R.string.player_in_practice))
                    QuestionText(title)
                    RichText(practice.bridge.text, style = MaterialTheme.typography.bodyLarge)
                } else {
                    ContextText(problem)
                    QuestionText(title)
                }
            }
            StepPicture(step, PictureFrame.Question)
            (content.content as? CategorizeContent)?.value?.fields?.excerpt?.let { excerpt ->
                val tint = MaterialTheme.zoonk.vizAccent
                RichText(
                    excerpt,
                    if (parseRichBlocks(excerpt).any { it is RichBlock.Table }) {
                        Modifier
                    } else {
                        Modifier
                            .drawBehind {
                                val width = 3.dp.toPx()
                                val x = if (layoutDirection == LayoutDirection.Ltr) width / 2 else size.width - width / 2
                                drawLine(tint, Offset(x, 0f), Offset(x, size.height), width)
                            }.padding(start = 15.dp)
                    },
                    style = MaterialTheme.typography.bodyLarge,
                )
            }
            if (canvasOnScreen) canvas()
        }

        if (part.showsTurn) {
            // The question keeps one place as the book folds, so a number half typed stays as typed.
            if (preview && !isWatched) {
                Box(Modifier.clearAndSetSemantics {}.focusProperties { canFocus = false }) {
                    canvas()
                    Box(Modifier.matchParentSize().pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } })
                }
            } else if (!canvasOnScreen) {
                canvas()
            }
            if (!preview) {
                if (canvasAsksFirst) QuestionAfterCanvas(check) else check()
            }
            if (!preview && practice != null) {
                if (result == null) {
                    if (help != null && !help.personal && help.isStuck) PracticeHints(state, actions, help)
                } else if (showsDebrief) {
                    PracticeDebrief(frame.check, result)
                }
            }
        }
    }
}

/** What's true whatever the learner did, where the bar doesn't already say it. */
@Composable
private fun PracticeDebrief(
    check: ActivityCheck,
    result: StepResult,
) {
    val why =
        when (check) {
            is ChoiceCheckValue -> {
                check.value.options
                    .firstOrNull { it.isCorrect }
                    ?.reason
            }

            is NumericCheckValue -> {
                check.value.explanation
            }

            is InteractionCheckValue -> {
                check.value.explanation
            }

            is ActivityCheck.ActivityCheckExploreValue -> {
                check.value.explanation
            }

            else -> {
                null
            }
        }
    if (!why.isNullOrBlank() && (!result.checked || result.feedback != why)) {
        RichText(why, style = MaterialTheme.typography.bodyLarge)
    }
}

private fun Modifier.whenTouched(
    screen: String,
    touch: () -> Unit,
) = onPreviewKeyEvent {
    touch()
    false
}.pointerInput(screen) {
    awaitEachGesture {
        awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        touch()
    }
}

@Composable
private fun QuestionAfterCanvas(question: @Composable () -> Unit) {
    val stage = LocalCanvasQuestion.current?.value ?: CanvasQuestion.Ready
    val picking = stage != CanvasQuestion.Ready
    val guard = rememberPressGuard(picking, arrives = true)
    if (stage != CanvasQuestion.Waiting) {
        CompositionLocalProvider(LocalOptionKeys provides (!picking && LocalOptionKeys.current)) {
            Box(Modifier.pressGuard(guard.takeUnless { picking })) { question() }
        }
    }
}

@Composable
private fun ActivityCheckArea(
    check: ActivityCheck,
    answer: ActivityAnswer?,
    phase: ActivityPhase,
    locked: Boolean,
    onAnswerChange: (ActivityAnswer?) -> Unit,
    rounded: ActivityRoundedAnswer?,
    minTolerance: ActivityTolerance?,
    isCorrect: Boolean?,
    onSubmit: () -> Unit,
    questionAlreadyShown: Boolean = false,
    missed: Boolean = false,
    onChoose: (ActivityAnswer?) -> Unit = onAnswerChange,
) {
    if (check is ChoiceCheckValue) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (!questionAlreadyShown) CheckQuestion(check.value.question)
            ChoiceOptions(
                options = check.value.options.map { ChoiceOption(it.id, it.text, it.isCorrect) },
                selectedId = answer.choiceId,
                isChecked = phase == ActivityPhase.Checked,
                isGuess = false,
                locked = locked,
                onSelect = { id -> onChoose(id?.let { choiceAnswer(it) }) },
                label = check.value.question,
                missedId = answer.choiceId.takeIf { missed },
            )
        }
    } else if (check is NumericCheckValue) {
        NumericCheckField(
            check.value,
            answer,
            locked,
            onAnswerChange,
            rounded,
            minTolerance,
            isCorrect,
            onSubmit,
            showQuestion = !questionAlreadyShown,
        )
    }
}

@Composable
private fun CheckQuestion(text: String) {
    RichText(text = text, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
}

/**
 * The shared answer box, as main's activity check uses it: the learner's own typing stays as typed until Check, which
 * writes it with the fewest digits that keep its grade, as core decides, and marks it; money keeps its sign where the
 * language writes it. The keyboard's Done checks, as main's Enter does.
 */
@Composable
private fun NumericCheckField(
    check: NumericCheck,
    answer: ActivityAnswer?,
    locked: Boolean,
    onAnswerChange: (ActivityAnswer?) -> Unit,
    rounded: ActivityRoundedAnswer?,
    minTolerance: ActivityTolerance?,
    isCorrect: Boolean?,
    onSubmit: () -> Unit,
    showQuestion: Boolean = true,
) {
    val locale = currentLocale()
    val value = answer.numericValue
    val places = rounded?.places?.toInt()

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (showQuestion) CheckQuestion(check.question)
        NumericAnswerField(
            question = spokenItemLine(check.question),
            entry = places?.let { NumericEntry(NumericEntry.Kind.Decimals, it) },
            unit =
                check.unit?.let {
                    NumericUnit(if (unitBeforeNumber(it, locale)) NumericUnit.Position.Prefix else NumericUnit.Position.Suffix, it)
                },
            mark = isCorrect?.let { if (it) AnswerMark.Correct else AnswerMark.Wrong },
            enabled = !locked,
            onAnswer = {
                val typed = (it as? Answer.Numeric)?.value
                if (typed != value) onAnswerChange(typed?.let { number -> numericAnswer(number) })
            },
            // An edit's observer runs a dispatch later, so the answer goes to the player again as Done is pressed.
            onSubmit = {
                (it as? Answer.Numeric)?.let { typed -> onAnswerChange(numericAnswer(typed.value)) }
                onSubmit()
            },
            initialValue = value,
            initialDigits = maxOf(places ?: 0, exactFractionDigitsFor(check.answer, check.allowed, value ?: check.answer)),
            checkedText =
                isCorrect?.let { right ->
                    value?.let { formatNumber(it, locale, check.checkedAnswerDigits(it, right, rounded, minTolerance)) }
                },
        )
    }
}

internal val NumericCheck.allowed: Double
    get() =
        when (tolerance.kind) {
            ActivityExpectedFormulaTolerance.Kind.UNKNOWN_DEFAULT_OPEN_API -> 0.0
            ActivityExpectedFormulaTolerance.Kind.ABSOLUTE -> tolerance.`value`
            ActivityExpectedFormulaTolerance.Kind.RELATIVE -> tolerance.`value` * abs(answer)
        }

@Composable
internal fun ExploredActivityCanvas(
    explore: ExploredActivity,
    cantListen: Boolean,
    stepId: String,
    navigator: LimitNavigator,
) {
    val renderer = explore.frame.renderer ?: return

    ActivityPanelNote(explore.frame) {
        renderer.canvas(
            ActivityProps(
                explore.content,
                answer = null,
                expected = explore.expected,
                isCorrect = null,
                phase = ActivityPhase.Explore,
                isLocked = false,
                onAnswerChange = {},
                cantListen = cantListen,
                baseMap = explore.baseMap,
                stepId = stepId,
                navigator = navigator,
                codeLanguage = explore.codeLanguage,
                score = explore.score,
            ),
        )
    }
}

@Composable
internal fun ActivityPanelNote(
    frame: ActivityFrame,
    content: @Composable () -> Unit,
) {
    val note: @Composable () -> Unit = { ActivityDataNote(frame) }
    ScreenCanvas { CompositionLocalProvider(LocalActivityNote provides note, content = content) }
}

@Composable
private fun ActivityDataNote(frame: ActivityFrame) {
    when (val data = frame.data ?: return) {
        is ExampleDataValue -> {
            DataNote(source = null)
        }

        is SourcedDataValue -> {
            val source = data.value.source
            val details = listOfNotNull(source.publisher, source.year?.toString()).joinToString(", ")
            DataNote(if (details.isEmpty()) source.title else "${source.title} ($details)", url = source.url?.toString())
        }
    }
}

private fun LessonStep.checkedBoard(
    answer: LessonAnswer?,
    result: StepResult,
): Pair<ActivityExplain, ActivityChecked>? {
    val content = content as? StepContent.Activity ?: return null
    val explain = content.frame.renderer?.explain ?: return null
    val checked = ActivityChecked(content.content, (answer as? LessonAnswer.Activity)?.answer, result.expected, result.isCorrect)
    return (explain to checked).takeIf { result.checked && explain.shows(checked) }
}

/** Main's `activityExplains`: whether a checked board has words for Explain beyond the bar's one reason. */
fun LessonStep.boardExplains(
    answer: LessonAnswer?,
    result: StepResult,
): Boolean = checkedBoard(answer, result) != null

/** Main's `ActivityExplain`: what a checked board says in words, which the board itself leaves out. */
@Composable
fun ActivityExplainParts(
    step: LessonStep,
    answer: LessonAnswer?,
    result: StepResult,
) {
    val (explain, checked) = step.checkedBoard(answer, result) ?: return
    explain.content(checked)
}
