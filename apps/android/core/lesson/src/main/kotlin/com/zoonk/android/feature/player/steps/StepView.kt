package com.zoonk.android.feature.player.steps

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.unit.Dp
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.activities.LocalContentLocale
import com.zoonk.android.feature.activities.choiceAnswer
import com.zoonk.android.feature.activities.isDrawn
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.drawing.BoardProgress
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.isDrawn
import com.zoonk.android.feature.player.engine.isLanguageStep
import com.zoonk.android.feature.player.engine.isOwnPictureDrawing
import com.zoonk.android.feature.player.engine.isRequiredPictureDrawing
import com.zoonk.android.feature.player.engine.lessonMap
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.waitsForDrawing
import com.zoonk.android.feature.player.language.ExerciseContent
import com.zoonk.android.feature.player.language.LanguageStepView
import com.zoonk.android.feature.player.language.LessonLanguage
import com.zoonk.android.feature.player.language.MultipleChoiceContent
import com.zoonk.android.feature.player.language.languageOptionAnswer
import com.zoonk.android.feature.player.language.replyLines
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.questions.isLongReading
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.LimitNavigator
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.format.formattingLocale
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue

/** The action bar's main button, for a screen that hands it keyboard focus once its answer is complete. */
val LocalPrimaryFocus = staticCompositionLocalOf<FocusRequester?> { null }

/** A screen that [sent] its own answer (a match board's last pair) hands focus to Continue once it's [checked]. */
@Composable
internal fun FocusPrimaryOnceChecked(
    sent: Boolean,
    checked: Boolean,
) {
    val primary = LocalPrimaryFocus.current ?: return
    val moveFocus = rememberMoveFocus()
    LaunchedEffect(checked) { if (checked && sent) moveFocus(primary) }
}

/**
 * Whether the screen in view came on the learner's Continue, never a reopened lesson, Back or a screen already answered: a
 * conversation's line plays as it arrives, and only then.
 */
val LocalScreenArrival = compositionLocalOf { false }

/** How tall a screen's one column shows at once; null where the screen isn't in one column. */
val LocalStepViewHeight = compositionLocalOf<Dp?> { null }

val LocalBuddyLook = compositionLocalOf<BuddyLook?> { null }

/** What a screen's view can ask the player to do. */
@Stable
interface StepActions {
    fun engage() = Unit

    fun hint(stepId: String) = Unit

    fun editPractice(
        stepId: String,
        key: String,
        value: String,
    ) = Unit

    fun replay() = Unit

    suspend fun uploadSketch(
        file: com.zoonk.android.feature.onboarding.PickedFile,
        stepId: String,
    ): String? = null

    fun deferPractice(stepId: String) = Unit

    /** The tool on a screen of the lesson's own has done its thing. */
    fun finishShown(stepId: String) = Unit

    fun select(answer: LessonAnswer?)

    fun restoreAnswer(answer: LessonAnswer) = select(answer)

    /** A view whose pick does more than select (a translation says its word) takes the number keys while it shows. */
    fun takeKeyPicks(pick: ((LessonAnswer?) -> Unit)?) = Unit

    /** A canvas whose number keys act on its own state (categorize's groups) takes them while it shows, saying whether a key did anything. */
    fun takeNumberKeys(keys: ((Int) -> Boolean)?) = Unit

    /** The action bar's main action, for a field's Enter key. */
    fun runPrimary()

    /** Checks the answer on screen, for a tool whose last move is the answer while the bar's main action is its own. */
    fun check() = runPrimary()

    fun dontKnow(stepId: String)

    fun explainFirst()

    /** The day's "I can't talk now": spoken screens are heard instead, or left out with nothing to hear. */
    val cantTalk: Boolean

    fun setCantTalk(chosen: Boolean)

    /** The day's "I can't listen now", which shows a sound to find by ear as its notes and a sentence to hear as text. */
    val cantListen: Boolean

    fun setCantListen(chosen: Boolean)

    suspend fun gradeSpoken(
        stepId: String,
        recording: VoiceRecording,
    ): GradeOutcome<Unit>

    /** The learner's own example on an explanation screen; null where the host has none. */
    fun exampleLine(stepId: String): Resource<String>?
}

/** The one place a screen kind gets its view; one the app can't show plays as the placeholder ([forThisApp]). */
@Composable
fun StepView(
    step: LessonStep,
    state: LessonPlayerState,
    screen: LessonScreen,
    actions: StepActions,
    navigator: LimitNavigator,
    language: LessonLanguage,
    part: StepPart,
    writingOptions: Boolean = true,
) {
    val answer = state.answers[step.id]
    val result = state.results[step.id]
    val locked = state.phase != LessonPhase.Playing || step.isRequiredPictureDrawing
    // Language lessons keep their look; a knowledge lesson's screens read the map its strip and opening draw.
    val marking = if (language.languages.isLanguageLesson) null else LessonMarking(state.lessonMap?.map, state.isDrawn)

    if (step.isHeard) {
        if (part.showsScreen) HeardView(step, state, locked, actions, language)
        return
    }

    val checked = state.phase == LessonPhase.Feedback
    CompositionLocalProvider(
        LocalStepChecked provides (checked && step.practice == null),
        LocalContentLocale provides formattingLocale(language.languages.learner),
    ) {
        when (val content = step.content) {
            is StepContent.Guess -> {
                GuessHookView(step, content, answer, result, locked, actions, part, marking)
            }

            is StepContent.Fact -> {
                FactHookView(step, content, part, marking)
            }

            is StepContent.Explanation -> {
                ExplanationView(step, content, wasShown = !state.waitsForDrawing(step), actions, navigator, part, marking)
            }

            is StepContent.WorkedExample -> {
                WorkedExampleView(step, content, revealed = state.revealed[step.id] ?: 1, part, marking)
            }

            is StepContent.Check -> {
                CheckView(content, answer, result, locked, screen, actions, part, marking)
            }

            is StepContent.Summary -> {
                if (part.showsScreen) SummaryView(content)
            }

            is StepContent.Map -> {
                if (part.showsScreen) LessonMapStepView(content)
            }

            is StepContent.TypedAnswer -> {
                TypedAnswerView(
                    step,
                    content,
                    answer,
                    state,
                    screen,
                    actions,
                    part,
                    marking,
                    writingOptions,
                    language,
                )
            }

            is StepContent.SpokenAnswer -> {
                SpokenAnswerView(step, content, answer, state, actions, navigator, language, part)
            }

            is StepContent.Activity -> {
                val endings = content.drawn
                if (endings == null) {
                    ActivityView(step, content, answer, result, state, actions, navigator, part)
                } else {
                    EndingsView(
                        step,
                        content,
                        endings,
                        state.practiceWork[BoardProgress.KEY],
                        isAnswered = answer != null,
                        isChecked = result != null,
                        locked,
                        actions,
                        part,
                        marking,
                    )
                }
            }

            is StepContent.Language -> {
                LanguageStepView(
                    content,
                    answer,
                    result ?: state.missedTry,
                    locked,
                    language,
                    actions,
                    part,
                    thread = state.replyLines(step, includeAnswer = false),
                )
            }

            is StepContent.Unsupported -> {
                if (part.showsScreen) UnsupportedStepView()
            }
        }
    }

    if (part.showsScreen && !checked && !step.isLanguageStep) step.citation?.let { LessonCitation(it) }
}

val LessonStep.hasPassage: Boolean
    get() =
        when (val part = content) {
            is StepContent.Check -> {
                !part.content.context.isNullOrBlank()
            }

            is StepContent.Language -> {
                part.kind == StepKind.MultipleChoice && !part.choice?.context.isNullOrBlank()
            }

            is StepContent.TypedAnswer -> {
                !part.content.context.isNullOrBlank()
            }

            else -> {
                false
            }
        }

/** Whether a screen's question comes with something to read or look at, what a lost picture showed included. */
internal val LessonStep.hasSupport: Boolean
    get() =
        image != null || picture != null || hasPassage ||
            when (val part = content) {
                is StepContent.Guess -> part.content.visual != null
                is StepContent.Check -> part.content.visual != null
                is StepContent.TypedAnswer -> part.content.visual != null
                else -> false
            }

private val StepContent.Language.choice: MultipleChoiceContent?
    get() = (exercise.toExercise()?.content as? ExerciseContent.MultipleChoice)?.content

/**
 * Whether a screen gives the learner enough to look at for a side of a tablet
 * ([com.zoonk.android.ui.scaffold.SpreadScreen]): a picture, a chart, a long text or the canvas its question asks about.
 */
val LessonStep.fillsPage: Boolean
    get() =
        !isHeard && lookedAt

private val LessonStep.lookedAt: Boolean
    get() =
        image != null || isOwnPictureDrawing ||
            when (val part = content) {
                is StepContent.Guess -> {
                    part.content.visual != null || isLongReading(part.content.question)
                }

                is StepContent.Fact -> {
                    part.content.visual != null || part.drawn != null
                }

                is StepContent.Explanation -> {
                    part.content.visual != null || part.explore != null || part.drawn != null
                }

                is StepContent.WorkedExample -> {
                    part.content.visual != null || isLongReading(part.content.problem)
                }

                is StepContent.Check -> {
                    part.content.visual != null || isLongReading(part.content.context, part.content.question)
                }

                is StepContent.TypedAnswer -> {
                    part.content.visual != null || isLongReading(part.content.context, part.content.question)
                }

                is StepContent.Activity -> {
                    part.frame.asksAboutCanvas || part.drawn != null
                }

                is StepContent.Language -> {
                    part.choice?.image != null || isLongReading(part.choice?.context, part.choice?.question)
                }

                else -> {
                    false
                }
            }

val LessonStep.drawsTurn: Boolean
    get() = !isHeard && hasTurn

private val LessonStep.hasTurn: Boolean
    get() =
        when (val content = content) {
            is StepContent.Summary, is StepContent.Map, is StepContent.Unsupported -> {
                false
            }

            is StepContent.Explanation -> {
                image != null || isOwnPictureDrawing || content.content.visual != null || content.explore != null || content.drawn != null
            }

            is StepContent.Fact -> {
                image != null || isOwnPictureDrawing || content.content.visual != null || content.drawn != null
            }

            is StepContent.Language -> {
                content.kind != StepKind.Alphabet
            }

            else -> {
                true
            }
        }

/**
 * The number keys a screen's views take while they show ([StepActions.takeKeyPicks], [StepActions.takeNumberKeys]), for a
 * screen that sends its keys to them: the lesson player and a lesson screen replayed from mistakes.
 */
class StepKeys {
    private var picks: ((LessonAnswer?) -> Unit)? = null
    private var numbers: ((Int) -> Boolean)? = null

    fun takePicks(pick: ((LessonAnswer?) -> Unit)?) {
        picks = pick
    }

    fun takeNumbers(keys: ((Int) -> Boolean)?) {
        numbers = keys
    }

    /**
     * The number key at [index] on [step]: the canvas that took the keys acts on it first; otherwise it makes the pick a
     * screen of options takes, through the view's own pick when it took them so a key does what a tap does, else
     * [select]. False when it does nothing.
     */
    fun press(
        step: LessonStep?,
        index: Int,
        state: LessonPlayerState,
        select: (LessonAnswer?) -> Unit,
    ): Boolean {
        if (numbers?.invoke(index) == true) return true
        val pick = step?.let { keyPick(it, index, state) } ?: return false
        (picks ?: select)(pick.answer)
        return true
    }
}

/** What a number key leaves picked: [answer] is null once pressing the pick again cleared it. */
@JvmInline
value class KeyPick(
    val answer: LessonAnswer?,
)

/** The pick a number key makes on a screen of options, a second press clearing it except a translation's; null where keys pick nothing. */
fun keyPick(
    step: LessonStep,
    index: Int,
    state: LessonPlayerState,
): KeyPick? {
    if (step.isRequiredPictureDrawing) return null

    val content = step.content
    val answer =
        when (content) {
            is StepContent.Check -> {
                content.content.options
                    .getOrNull(index)
                    ?.let { LessonAnswer.Check(it.id) }
            }

            is StepContent.Guess -> {
                content.content.options
                    .getOrNull(index)
                    ?.let { LessonAnswer.Hook(it.id) }
            }

            is StepContent.Activity -> {
                val picked =
                    content.frame.renderer
                        ?.keyPick
                        ?.invoke(content.content, index)
                        ?: (content.frame.check as? ChoiceCheckValue)
                            ?.value
                            ?.options
                            ?.getOrNull(index)
                            ?.let { choiceAnswer(it.id) }
                picked?.let(LessonAnswer::Activity)
            }

            is StepContent.Language -> {
                languageOptionAnswer(content, index)
            }

            else -> {
                null
            }
        } ?: return null

    val keepsPick = answer is LessonAnswer.Translation
    return KeyPick(answer.takeUnless { !keepsPick && it == state.answers[step.id] })
}
