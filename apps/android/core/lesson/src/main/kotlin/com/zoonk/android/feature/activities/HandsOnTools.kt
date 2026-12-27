package com.zoonk.android.feature.activities

import androidx.core.graphics.get
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.code.withinTolerance
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.practiceValue
import com.zoonk.android.feature.player.model.ActivityFrame
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.accepts
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.api.models.ActivityCheck
import kotlinx.coroutines.flow.firstOrNull
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentChartReaderValue as ChartReaderContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFindErrorValue as FindErrorContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentKeyboardFretboardValue as KeyboardFretboardContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentMapExplorerValue as MapExplorerContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPatternTesterValue as PatternTesterContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentShortWritingValue as ShortWritingContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSpeakValue as SpeakContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields as PatternTesterFields

/**
 * Main's `hands-on-tools.ts`: the tools a lesson outside languages practices with. Nothing a learner tries on one counts against
 * them: a try that doesn't work stays on the tool, says what to change and is never sent.
 */
private val HANDS_ON_TOOLS =
    setOf(
        "chartReader",
        "codeRunner",
        "codeTracer",
        "findError",
        "formulaModel",
        "keyboardFretboard",
        "mapExplorer",
        "matchPairs",
        "notationPlayer",
        "patternTester",
        "processOrder",
        "rhythmTapper",
        "shortWriting",
        "sketch",
        "speak",
        "sqlPlayground",
        "timeline",
    )

/** A tune or a rhythm is another one on each try, so hearing the lesson's own isn't hearing it. */
private val NEW_EACH_TIME = setOf("notationPlayer", "rhythmTapper")

/** Each does something by itself: a program runs, a tune plays. */
private val SHOWN_FIRST = setOf("codeRunner", "notationPlayer", "rhythmTapper")

/** Tools whose last move is the answer. */
private val SELF_CHECKING = setOf("codeRunner", "codeTracer", "processOrder")

val ActivityFrame.isHandsOn: Boolean get() = practice != null && template in HANDS_ON_TOOLS

internal val ActivityFrame.checksItself: Boolean get() = template in SELF_CHECKING

/**
 * Whether the learner first watches or hears the tool do something (a program run, a chord sound). With nothing to show, or once the
 * lesson showed it, a screen before the work would only say the same thing twice.
 */
val StepContent.Activity.isShownFirst: Boolean
    get() {
        if (!frame.isHandsOn) return frame.practice != null
        if (isShownByLesson && frame.template !in NEW_EACH_TIME) return false
        return when (val tool = content) {
            is ChartReaderContent -> tool.value.fields.spans.size > 1
            is KeyboardFretboardContent -> tool.value.fields.byEar != true && tool.value.fields.start != null
            else -> frame.template in SHOWN_FIRST
        }
    }

/** Whether touching one thing on the screen is the whole answer, so nothing waits for a Check. */
val StepContent.Activity.answersOnTouch: Boolean
    get() {
        if (!frame.isHandsOn) return false
        if (frame.check is ActivityCheck.ActivityCheckChoiceValue || content is FindErrorContent) return true
        return (content as? MapExplorerContent)
            ?.value
            ?.fields
            ?.target
            ?.count == 1L
    }

/** The question a tool asks about what it showed. Its own instruction would be a second one. */
internal val ActivityFrame.askedQuestion: String?
    get() {
        if (!isHandsOn) return null
        return when (val asked = check) {
            is ActivityCheck.ActivityCheckChoiceValue -> asked.value.question
            is ActivityCheck.ActivityCheckNumericValue -> asked.value.question
            else -> null
        }
    }

/** What the learner has to know to do the work, over the line that asks for it. */
internal val StepContent.Activity.problem: String?
    get() =
        content.toolProblem ?: frame.practice
            ?.bridge
            ?.text
            ?.takeUnless { isShownFirst }

private val PatternTesterFields.task: String?
    get() =
        when (this) {
            is PatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsRegexValue -> value.task
            is PatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaValue -> value.task
            else -> null
        }

private val ActivityStepContent.toolProblem: String?
    get() =
        when (this) {
            is FindErrorContent -> value.fields.problem
            is PatternTesterContent -> value.fields.task
            is ShortWritingContent -> value.fields.situation
            is SpeakContent -> value.fields.situation
            else -> null
        }

/**
 * Whether what's being checked is only a try. A solution the learner asked to see isn't one, and neither is an answer with no right
 * or wrong, such as a message in their own words.
 */
fun LessonStep.isMissedTry(answer: LessonAnswer): Boolean {
    val task = content as? StepContent.Activity ?: return false
    val given = (answer as? LessonAnswer.Activity)?.answer ?: return false
    if (!task.frame.isHandsOn || given.isRevealed) return false
    return when (val check = task.frame.check) {
        is ActivityCheck.ActivityCheckChoiceValue -> {
            check.value.options.none { it.id == given.choiceId && it.isCorrect }
        }

        is ActivityCheck.ActivityCheckNumericValue -> {
            val value = task.practiceValue(given) ?: return true
            if (task.frame.usesControls) {
                !withinTolerance(check.value.answer, check.value.tolerance, value)
            } else {
                !check.value.accepts(value, task.minTolerance)
            }
        }

        is ActivityCheck.ActivityCheckInteractionValue -> {
            task.frame.renderer
                ?.practice
                ?.isRight
                ?.invoke(task.content, given) == false
        }

        else -> {
            false
        }
    }
}

/** Whether the tool says itself what a try did, in place of the line every other one shares. */
val StepContent.Activity.saysMiss: Boolean get() =
    frame.renderer
        ?.practice
        ?.saysMiss == true

/** Why the option they tried isn't it, or the next thing to look at. */
fun LessonStep.missLine(answer: LessonAnswer?): String? {
    val task = content as? StepContent.Activity ?: return null
    val picked = (answer as? LessonAnswer.Activity)?.answer.choiceId
    val options = (task.frame.check as? ActivityCheck.ActivityCheckChoiceValue)?.value?.options
    val reason = options?.firstOrNull { it.id == picked }?.reason
    return reason?.takeIf(String::isNotBlank) ?: task.frame.practice
        ?.hints
        ?.lastOrNull()
        ?.text
}
