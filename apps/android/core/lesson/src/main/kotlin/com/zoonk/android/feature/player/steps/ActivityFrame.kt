package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.geometry.Offset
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
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.LocalPracticeWork
import com.zoonk.android.feature.activities.PracticeHints
import com.zoonk.android.feature.activities.PracticeWork
import com.zoonk.android.feature.activities.beforeAfterRenderer
import com.zoonk.android.feature.activities.boardRenderer
import com.zoonk.android.feature.activities.chartReaderRenderer
import com.zoonk.android.feature.activities.choiceAnswer
import com.zoonk.android.feature.activities.choiceId
import com.zoonk.android.feature.activities.code.codeRunnerRenderer
import com.zoonk.android.feature.activities.code.codeTracerRenderer
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.code.patternTesterRenderer
import com.zoonk.android.feature.activities.code.sqlPlaygroundRenderer
import com.zoonk.android.feature.activities.fillTableRenderer
import com.zoonk.android.feature.activities.findErrorRenderer
import com.zoonk.android.feature.activities.geometry.geometryBoardRenderer
import com.zoonk.android.feature.activities.geometry.lineCrossingRenderer
import com.zoonk.android.feature.activities.geometry.moleculeBuilderRenderer
import com.zoonk.android.feature.activities.geometry.unitCircleRenderer
import com.zoonk.android.feature.activities.guessRevealRenderer
import com.zoonk.android.feature.activities.math.areaModelRenderer
import com.zoonk.android.feature.activities.math.balanceRenderer
import com.zoonk.android.feature.activities.math.distributionExplorerRenderer
import com.zoonk.android.feature.activities.math.formulaModelRenderer
import com.zoonk.android.feature.activities.math.numberLineRenderer
import com.zoonk.android.feature.activities.math.randomSimulationRenderer
import com.zoonk.android.feature.activities.music.keyboardFretboardRenderer
import com.zoonk.android.feature.activities.music.notationPlayerRenderer
import com.zoonk.android.feature.activities.music.rhythmTapperRenderer
import com.zoonk.android.feature.activities.numericAnswer
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.opensTitle
import com.zoonk.android.feature.activities.patternTableRenderer
import com.zoonk.android.feature.activities.play.PLAY
import com.zoonk.android.feature.activities.play.canDrawFrom
import com.zoonk.android.feature.activities.play.playRenderer
import com.zoonk.android.feature.activities.reasoning.argumentBuilderRenderer
import com.zoonk.android.feature.activities.reasoning.combinationGridRenderer
import com.zoonk.android.feature.activities.reasoning.fillsGridFirst
import com.zoonk.android.feature.activities.reasoning.mapExplorerRenderer
import com.zoonk.android.feature.activities.reasoning.markTextRenderer
import com.zoonk.android.feature.activities.reasoning.sourceComparisonRenderer
import com.zoonk.android.feature.activities.rememberPracticeHelp
import com.zoonk.android.feature.activities.sceneRenderer
import com.zoonk.android.feature.activities.sheetRenderer
import com.zoonk.android.feature.activities.shortWritingRenderer
import com.zoonk.android.feature.activities.sorting.categorizeRenderer
import com.zoonk.android.feature.activities.sorting.causeEffectChainRenderer
import com.zoonk.android.feature.activities.sorting.labeledDiagramRenderer
import com.zoonk.android.feature.activities.sorting.matchPairsRenderer
import com.zoonk.android.feature.activities.sorting.processOrderRenderer
import com.zoonk.android.feature.activities.sorting.timelineRenderer
import com.zoonk.android.feature.activities.stepSolverRenderer
import com.zoonk.android.feature.activities.usesControls
import com.zoonk.android.feature.activities.workedAnswer
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.exploration
import com.zoonk.android.feature.player.engine.isRequiredPictureDrawing
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityFrame
import com.zoonk.android.feature.player.model.ActivityTolerance
import com.zoonk.android.feature.player.model.ExploredActivity
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.NumericCheck
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.canvasOwnsAnswer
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
        "areaModel" to areaModelRenderer,
        "argumentBuilder" to argumentBuilderRenderer,
        "balance" to balanceRenderer,
        "beforeAfter" to beforeAfterRenderer,
        "board" to boardRenderer,
        "categorize" to categorizeRenderer,
        "causeEffectChain" to causeEffectChainRenderer,
        "chartReader" to chartReaderRenderer,
        "codeRunner" to codeRunnerRenderer,
        "codeTracer" to codeTracerRenderer,
        "combinationGrid" to combinationGridRenderer,
        "distributionExplorer" to distributionExplorerRenderer,
        "findError" to findErrorRenderer,
        "formulaModel" to formulaModelRenderer,
        "geometryBoard" to geometryBoardRenderer,
        "guessReveal" to guessRevealRenderer,
        "keyboardFretboard" to keyboardFretboardRenderer,
        "labeledDiagram" to labeledDiagramRenderer,
        "lineCrossing" to lineCrossingRenderer,
        "mapExplorer" to mapExplorerRenderer,
        "markText" to markTextRenderer,
        "matchPairs" to matchPairsRenderer,
        "moleculeBuilder" to moleculeBuilderRenderer,
        "notationPlayer" to notationPlayerRenderer,
        "numberLine" to numberLineRenderer,
        "patternTable" to patternTableRenderer,
        "patternTester" to patternTesterRenderer,
        PLAY to playRenderer,
        "processOrder" to processOrderRenderer,
        "randomSimulation" to randomSimulationRenderer,
        "rhythmTapper" to rhythmTapperRenderer,
        "sourceComparison" to sourceComparisonRenderer,
        "sqlPlayground" to sqlPlaygroundRenderer,
        "stepSolver" to stepSolverRenderer,
        "fillTable" to fillTableRenderer,
        "scene" to sceneRenderer,
        "sketch" to com.zoonk.android.feature.activities.sketchRenderer,
        "sheet" to sheetRenderer,
        "shortWriting" to shortWritingRenderer,
        "speak" to
            ActivityRenderer(badge = {
                null
            }, canvas = {
                androidx.compose.material3.Text(
                    (it.content as com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSpeakValue)
                        .value.fields.situation,
                )
            }),
        "timeline" to timelineRenderer,
        "unitCircle" to unitCircleRenderer,
    )

internal val ActivityFrame.renderer: ActivityRenderer?
    get() = if (hasSupportedCanvas) activityRenderers[template] else null

/** A question about a picture this build can't draw can't be answered, whatever its check. */
val StepContent.Activity.isPlayable: Boolean
    get() = frame.renderer != null && frame.canDrawFrom(score)

/** The question is about what the canvas shows, so the two sit side by side on a spread. */
internal val ActivityFrame.asksAboutCanvas: Boolean
    get() = practice == null && check !is InteractionCheckValue && !canvasOwnsAnswer(template)

/** Main's `ActivityStep`: the badge and prompt, the picture, the check and the template's canvas, then its own feedback. */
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
    val showsDebrief = result != null && (!state.notebook || !result.checked)
    val given = if (preview) null else (answer as? LessonAnswer.Activity)?.answer
    val solution = practice != null && given.isRevealed && result != null
    val activityAnswer = if (solution) result.expected.workedAnswer(content) ?: given else given
    val help = if (part.showsTurn) rememberPracticeHelp(state, actions) else null
    val locked = preview || state.phase != LessonPhase.Playing || step.isRequiredPictureDrawing
    val onAnswerChange = { next: ActivityAnswer? -> if (!locked) actions.select(next?.let(LessonAnswer::Activity)) }
    val ownsAnswer = canvasOwnsAnswer(frame.template) || frame.usesControls
    val rounded = content.roundedAnswer
    val numericQuestion =
        (frame.check as? NumericCheckValue)?.value?.question?.takeIf {
            renderer?.numericQuestionAsTitle?.invoke(content.content) == true
        }
    val check: @Composable () -> Unit = {
        if (!ownsAnswer) {
            ActivityCheckArea(
                frame.check,
                activityAnswer,
                phase,
                locked,
                onAnswerChange,
                rounded,
                content.minTolerance,
                result?.isCorrect?.takeUnless { solution },
                actions::runPrimary,
                numericQuestion != null,
            )
        }
    }
    val fillsFirst = renderer == combinationGridRenderer && remember(content.content) { fillsGridFirst(content.content) }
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
            onComplete = { done ->
                onAnswerChange(done)
                if (!locked) actions.runPrimary()
            },
            preview = preview,
            showsDebrief = showsDebrief,
            stepId = step.id,
            step = step,
            navigator = navigator,
            codeLanguage = content.codeLanguage,
            readings = result?.readings,
            score = content.score,
        )

    // On a spread, a canvas the question asks about sits under its prompt; an interaction's canvas is the answer, so it stays
    // with the learner's turn.
    val canvasOnScreen = part != StepPart.Whole && frame.asksAboutCanvas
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
                    CompositionLocalProvider(LocalPracticeHelp provides help, LocalPracticeWork provides work) { it.canvas(props) }
                }
            }
        }
    }

    QuestionScene(spacing = if (practice != null && !preview) 6.dp else QUESTION_SPACING) {
        if (part.showsScreen) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val title =
                    when {
                        preview && practice != null -> practice.bridge.title
                        solution -> stringResource(R.string.activities_code_solution)
                        step.exploration && result != null -> renderer?.practice?.title?.invoke(props) ?: frame.prompt
                        else -> numericQuestion ?: frame.prompt
                    }
                if (preview) Eyebrow(stringResource(R.string.player_in_practice))
                renderer?.badge?.invoke(content.content)?.takeIf { practice == null }?.let { badge ->
                    val label = stringResource(badge.label)
                    if (!opensTitle(label, title)) Eyebrow(label, icon = badge.icon)
                }
                QuestionText(title)
            }
            if (practice != null && (preview || (state.notebook && !showsDebrief))) {
                RichText(practice.bridge.text, style = MaterialTheme.typography.bodyLarge)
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
            if (preview && frame.template != "labeledDiagram") {
                Box(Modifier.clearAndSetSemantics {}.focusProperties { canFocus = false }) {
                    canvas()
                    Box(Modifier.matchParentSize().pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } })
                }
            } else if (!preview && !canvasOnScreen) {
                canvas()
            }
            if (!preview) {
                if (fillsFirst) QuestionAfterCanvas(check) else check()
            }
            if (!preview && practice != null) {
                if (result == null) {
                    if (help != null && !help.personal) PracticeHints(state, actions, help)
                } else if (showsDebrief) {
                    val why =
                        when (val test = frame.check) {
                            is ChoiceCheckValue -> {
                                test.value.options
                                    .firstOrNull { it.isCorrect }
                                    ?.reason
                            }

                            is NumericCheckValue -> {
                                test.value.explanation
                            }

                            is InteractionCheckValue -> {
                                test.value.explanation
                            }

                            is ActivityCheck.ActivityCheckExploreValue -> {
                                test.value.explanation
                            }

                            else -> {
                                null
                            }
                        }
                    if (!why.isNullOrBlank() && (!result.checked || result.feedback != why)) {
                        val explanation: @Composable () -> Unit = { RichText(why, style = MaterialTheme.typography.bodyLarge) }
                        renderer?.practice?.feedback?.invoke(props, explanation) ?: explanation()
                    }
                }
            }
        }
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
) {
    if (check is ChoiceCheckValue) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            CheckQuestion(check.value.question)
            ChoiceOptions(
                options = check.value.options.map { ChoiceOption(it.id, it.text, it.isCorrect) },
                selectedId = answer.choiceId,
                isChecked = phase == ActivityPhase.Checked,
                isGuess = false,
                locked = locked,
                onSelect = { id -> onAnswerChange(id?.let { choiceAnswer(it) }) },
                label = check.value.question,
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
                if (typed != value) onAnswerChange(typed?.let { number -> numericAnswer(number, answer) })
            },
            // An edit's observer runs a dispatch later, so the answer goes to the player again as Done is pressed.
            onSubmit = {
                (it as? Answer.Numeric)?.let { typed -> onAnswerChange(numericAnswer(typed.value, answer)) }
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
private fun ActivityPanelNote(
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
