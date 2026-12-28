package com.zoonk.android.feature.activities

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.semantics.text
import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.LimitNavigator
import com.zoonk.api.models.ActivityBaseMap
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.ActivityRoundedAnswer
import com.zoonk.api.models.PlayScore
import java.util.Locale

/** [Explore] draws the canvas on an explanation screen: nothing to answer, and [ActivityProps.expected] is the solved end state when the template checks only that. */
enum class ActivityPhase { Answering, Checked, Explore }

/** Main's `hidesAskedTotal`: a total the question may ask for waits for the check; an interaction check's total is part of the activity. */
fun hidesAskedTotal(
    check: ActivityCheck,
    phase: ActivityPhase,
): Boolean =
    check !is ActivityCheck.ActivityCheckInteractionValue &&
        phase == ActivityPhase.Answering

/**
 * What a template's canvas gets. The screen's answer is the player's, never the canvas's own;
 * [expected] and [isCorrect] come from the server's check, so a canvas draws them and never grades.
 * While [isLocked] (being checked or checked) the player takes no new answer, so a canvas changes nothing.
 * [baseMap] is a map activity's base map as the API draws it, with its places already projected.
 * [takeNumberKeys] gives the screen's number keys to a canvas whose keys act on its own state.
 * [onComplete] gives an answer and checks it at once, for a canvas whose last move finishes it, as a match board's last pair.
 * [stepId] is the step it's drawn on, for work a canvas holds past a rotation, and [navigator] takes a limit's way on.
 * [codeLanguage] is a code runner's language as the server describes it.
 * [score] is what a `play` set draws, sounds and listens for, worked out by core.
 * [checksOnTouch] when touching one thing is the whole answer, which goes to [onComplete].
 * [missed] while the try on screen is the one that just didn't work: the canvas marks what's wrong and stays open.
 */
data class ActivityProps(
    val content: ActivityStepContent,
    val answer: ActivityAnswer?,
    val expected: ActivityExpected?,
    val isCorrect: Boolean?,
    val phase: ActivityPhase,
    val isLocked: Boolean,
    val onAnswerChange: (ActivityAnswer?) -> Unit,
    val cantListen: Boolean = false,
    val onCantListenChange: (Boolean) -> Unit = {},
    val baseMap: ActivityBaseMap? = null,
    val takeNumberKeys: (((Int) -> Boolean)?) -> Unit = {},
    val roundedAnswer: ActivityRoundedAnswer? = null,
    val onComplete: (ActivityAnswer) -> Unit = onAnswerChange,
    val step: com.zoonk.android.feature.player.model.LessonStep? = null,
    val preview: Boolean = false,
    val showsDebrief: Boolean = false,
    val stepId: String = "",
    val navigator: LimitNavigator? = null,
    val codeLanguage: CodeLanguageDescriptor? = null,
    val readings: ActivityReadings? = null,
    val score: PlayScore? = null,
    val missed: Boolean = false,
    val checksOnTouch: Boolean = false,
    /** Set only with [preview], on a screen of the lesson's own. */
    val shown: ShownWords? = null,
) {
    val isChecked: Boolean get() = phase == ActivityPhase.Checked
    val isExploring: Boolean get() = phase == ActivityPhase.Explore

    /** Whether a try on this tool counts for nothing. */
    val isHandsOn: Boolean get() = (step?.content as? StepContent.Activity)?.frame?.isHandsOn == true

    /** What a miss says when the tool knows no reason of its own. */
    val lastHint: String? get() =
        step
            ?.practice
            ?.hints
            ?.lastOrNull()
            ?.text

    /** Takes one thing touched: the whole answer where touching is one ([checksOnTouch]), otherwise a pick a second touch takes back. */
    fun choose(next: ActivityAnswer) =
        when {
            checksOnTouch -> onComplete(next)
            next == answer -> onAnswerChange(null)
            else -> onAnswerChange(next)
        }
}

/** What a lesson says once a tool has done its thing by itself, in place of the tool's own words. */
class ShownWords(
    /** The learner already watched it, so it opens as it ended. */
    val isDone: Boolean,
    val word: String,
    val line: String,
    val onDone: () -> Unit,
)

enum class CanvasQuestion { Waiting, Editing, Ready }

/** How the lesson itself writes its numbers, whatever language the app is in. */
val LocalContentLocale = staticCompositionLocalOf<Locale> { Locale.getDefault() }

val LocalCanvasQuestion = staticCompositionLocalOf<MutableState<CanvasQuestion>?> { null }

@Composable
fun rememberCanvasQuestion(screen: Any) = remember(screen) { mutableStateOf(CanvasQuestion.Waiting) }

/** Holds the step's question back while the canvas still [asks] something of its own, so the screen asks one thing at a time. */
@Composable
internal fun CanvasAsks(asks: Boolean) {
    val question = LocalCanvasQuestion.current ?: return
    SideEffect { question.value = if (asks) CanvasQuestion.Waiting else CanvasQuestion.Ready }
}

/** A checked board as Explain reads it: the answer the server checked and the end state it expected. */
data class ActivityChecked(
    val content: ActivityStepContent,
    val answer: ActivityAnswer?,
    val expected: ActivityExpected?,
    val isCorrect: Boolean,
)

/**
 * Main's renderer `explain`: what a board's check has to say in words. The board itself only draws the right state, so nothing
 * on its screen moves to make room for a sentence; [shows] says whether there's anything, so the bar offers Explain only then.
 */
class ActivityExplain(
    val shows: (ActivityChecked) -> Boolean = { true },
    val content: @Composable (ActivityChecked) -> Unit,
)

class ActivityRenderer(
    val canvas: @Composable (ActivityProps) -> Unit,
    val keyPick: ((ActivityStepContent, Int) -> ActivityAnswer?)? = null,
    val explain: ActivityExplain? = null,
    val practice: PracticeTool = PracticeTool(),
    val numericQuestionAsTitle: (ActivityStepContent) -> Boolean = { false },
    /** The canvas asks something of its own first and holds the check question back, through [LocalCanvasQuestion]. */
    val asksFirst: (ActivityStepContent) -> Boolean = { false },
)

/**
 * [isRight] grades a tool whose own check has no options or number, so a try that isn't right never leaves the device. [saysMiss]
 * when the tool says itself what a try did.
 */
class PracticeTool(
    val sandbox: Boolean = false,
    val solution: ((ActivityStepContent) -> ActivityAnswer?)? = null,
    val read: (StepContent.Activity, ActivityAnswer?) -> PracticeReading? = { _, _ -> null },
    val isRight: ((ActivityStepContent, ActivityAnswer) -> Boolean)? = null,
    val saysMiss: Boolean = false,
    val retry: (ActivityStepContent, ActivityAnswer) -> ActivityAnswer? = { _, _ -> null },
    val numeric: ((ActivityStepContent, Map<String, Double>, String?) -> Double?)? = null,
    val title: @Composable (ActivityProps) -> String? = { null },
)

data class PracticeReading(
    val ready: Boolean,
    val distance: Double,
    val turn: PracticeTurn? = null,
)

data class PracticeTurn(
    @StringRes val label: Int,
    val answer: ActivityAnswer,
)
