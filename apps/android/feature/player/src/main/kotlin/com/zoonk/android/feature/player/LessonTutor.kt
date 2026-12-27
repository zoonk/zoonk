package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.IntState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import com.zoonk.android.R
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
import com.zoonk.android.feature.tutor.TutorAvatar
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorQuote
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.askText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.api.models.LessonTutorSuggestion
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

internal val SIMPLER_SUGGESTION = LessonTutorSuggestion.Id.SIMPLER.value

@Composable
internal fun AskBuddyOffer(
    identity: TutorIdentity,
    onAsk: () -> Unit,
    onDismiss: () -> Unit,
) {
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        HorizontalDivider()
        Text(stringResource(R.string.player_offer_taking_time, identity.name), style = MaterialTheme.typography.bodyMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onAsk) {
                if (identity.look != null) {
                    TutorAvatar(identity, ButtonDefaults.IconSize, Modifier.padding(end = ButtonDefaults.IconSpacing))
                }
                Text(identity.askText())
            }
            TextButton(onClick = onDismiss) { Text(stringResource(R.string.player_offer_no_thanks)) }
        }
    }
}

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

/** Main's struggle pause: no press, scroll or key on an explanation for its pause while the app shows. */
@Composable
internal fun StrugglePause(
    step: LessonStep,
    position: Int,
    touches: IntState,
    offer: @Composable () -> Unit,
) {
    val pause = remember(step) { step.strugglePauseMs() } ?: return
    var stuck by rememberSaveable(step.id, position) { mutableStateOf(false) }
    val shown =
        LocalLifecycleOwner.current.lifecycle
            .currentStateAsState()
            .value
            .isAtLeast(Lifecycle.State.STARTED)
    val touched = touches.intValue

    LaunchedEffect(step.id, position, touched, shown) {
        if (shown && !stuck) {
            delay(pause)
            stuck = true
        }
    }

    if (stuck) offer()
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
