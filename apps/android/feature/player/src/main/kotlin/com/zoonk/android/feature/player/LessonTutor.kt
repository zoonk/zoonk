package com.zoonk.android.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.IntState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.lessonStepIds
import com.zoonk.android.feature.player.engine.strugglePauseMs
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.player.steps.splitQuestionData
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorQuote
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.TutorSuggestion
import kotlinx.coroutines.delay

@Immutable
class LessonTutor(
    val identity: TutorIdentity,
    val suggestions: List<TutorSuggestion> = emptyList(),
    val canAsk: Boolean = true,
    val conversation: @Composable (
        context: LessonTutorContext,
        suggestions: List<TutorSuggestion>,
        offer: TutorSuggestion?,
        onOfferTaken: () -> Unit,
        onDismiss: (() -> Unit)?,
    ) -> Unit,
)

/**
 * Text that teaches, which the buddy can explain another way: an explanation, a hook's fact, or the lesson's map. On the
 * lesson's own drawing, the drawing takes the page beside the words.
 */
internal val LessonStep.teachesInText: Boolean
    get() =
        when (val content = content) {
            is StepContent.Explanation -> content.drawn == null
            is StepContent.Fact -> content.drawn == null
            else -> content is StepContent.Map
        }

/** Main's struggle pause: no press, scroll or key on a teaching screen for its pause while the app shows. */
@Composable
internal fun rememberStrugglePause(
    step: LessonStep?,
    position: Int,
    touches: IntState,
): Boolean {
    var stuck by rememberSaveable(step?.id, position) { mutableStateOf(false) }
    val pause = remember(step) { step?.strugglePauseMs() } ?: return false
    val shown =
        LocalLifecycleOwner.current.lifecycle
            .currentStateAsState()
            .value
            .isAtLeast(Lifecycle.State.STARTED)
    val touched = touches.intValue

    LaunchedEffect(step?.id, position, touched, shown) {
        if (shown && !stuck) {
            delay(pause)
            stuck = true
        }
    }

    return stuck
}

/** What the buddy is asked about on [screen]: the learner's checked answer, the screen, or the lesson before its first screen. */
internal fun LessonPlayerState.tutorScope(screen: LessonScreen): TutorScope {
    val step = screen.step?.takeUnless { it.kind == StepKind.Map } ?: return TutorScope.Lesson(lessonId, lessonStepIds)
    val number = position + 1
    val checked = answers[step.id]?.takeIf { phase == LessonPhase.Feedback && step.id in results }?.toApi()
    return if (checked != null) TutorScope.Answer(lessonId, step.id, number, checked) else TutorScope.Step(lessonId, step.id, number)
}

data class LessonTutorContext(
    val scope: TutorScope,
    val quote: TutorQuote?,
)

internal fun LessonStep.practiceTutorContext(
    lessonId: String,
    number: Int,
): LessonTutorContext {
    val question = content.quoteText()?.shortQuote()
    return LessonTutorContext(TutorScope.Step(lessonId, id, number), question?.let { TutorQuote(it) })
}

internal fun LessonPlayerState.tutorContext(screen: LessonScreen): LessonTutorContext {
    val scope = tutorScope(screen)
    val step = screen.step ?: return LessonTutorContext(scope, null)
    val question = step.content.quoteText()?.shortQuote() ?: return LessonTutorContext(scope, null)
    val answer = results[step.id]?.answerText?.takeIf { phase == LessonPhase.Feedback && step.kind != StepKind.Hook && it.isNotBlank() }
    val written = step.content is StepContent.TypedAnswer || step.content is StepContent.SpokenAnswer
    return LessonTutorContext(scope, TutorQuote(question, answer, written = written && answer != null))
}

private fun StepContent.quoteText(): String? =
    when (this) {
        is StepContent.Check -> splitQuestionData(content.question).second

        is StepContent.TypedAnswer -> splitQuestionData(content.question).second

        is StepContent.Guess -> splitQuestionData(content.question).second

        is StepContent.Activity -> frame.prompt

        is StepContent.SpokenAnswer -> content.prompt

        is StepContent.Explanation -> content.title

        is StepContent.WorkedExample -> content.title

        is StepContent.Fact, is StepContent.Language, is StepContent.Summary,
        is StepContent.Map, is StepContent.Unsupported,
        -> null
    }

private const val QUOTE_LENGTH = 80
private val SPACE = Regex("[\\s\\p{Z}]+")

private fun String.shortQuote(): String? {
    val line = trim().replace(SPACE, " ").ifEmpty { return null }
    if (line.length <= QUOTE_LENGTH) return line
    val cut = line.take(QUOTE_LENGTH)
    val space = cut.lastIndexOf(' ')
    return (if (space > QUOTE_LENGTH / 2) cut.take(space) else cut.dropLastWhile { it.isHighSurrogate() }) + "…"
}

/** Main's miss: a checked answer shown wrong, never a hook's guess. */
internal fun LessonPlayerState.showsMiss(screen: LessonScreen): Boolean {
    val step = screen.step ?: return false
    val result = results[step.id]
    return phase == LessonPhase.Feedback && result != null && result.checked && !result.isCorrect && step.content.kind != StepKind.Hook
}
