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
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.engine.lessonStepIds
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.player.steps.splitQuestionData
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorAvatar
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorOffer
import com.zoonk.android.feature.tutor.TutorQuote
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.askText
import com.zoonk.android.feature.tutor.thread
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.api.models.LessonTutorSuggestion

@Immutable
class LessonTutor(
    val identity: TutorIdentity,
    val suggestions: List<TutorSuggestion> = emptyList(),
    override val canAsk: Boolean = true,
    val conversation: @Composable (
        context: LessonTutorContext,
        suggestions: List<TutorSuggestion>,
        offer: TutorOffer?,
        onOfferTaken: () -> Unit,
        onDismiss: (() -> Unit)?,
    ) -> Unit,
) : LessonHelper {
    private val simpler get() = suggestions.firstOrNull { it.id == SIMPLER_SUGGESTION }

    override val saysSimpler get() = simpler != null

    override val look get() = identity.look

    override fun about(
        state: LessonPlayerState,
        screen: LessonScreen,
    ): LessonQuestion = Question(state.tutorContext(screen))

    override fun about(
        lessonId: String,
        step: LessonStep,
        number: Int,
    ): LessonQuestion = Question(step.practiceTutorContext(lessonId, number))

    @Composable
    override fun Offer(
        onAsk: () -> Unit,
        onDismiss: () -> Unit,
    ) = AskBuddyOffer(identity, onAsk, onDismiss)

    private inner class Question(
        private val context: LessonTutorContext,
    ) : LessonQuestion {
        override val thread get() = context.scope.thread

        @Composable
        override fun Button(
            nudged: Boolean,
            onClick: () -> Unit,
        ) = TutorAskButton(context.scope, identity, nudged = nudged, onClick = onClick)

        @Composable
        override fun Conversation(
            first: FirstAsk?,
            onFirstTaken: () -> Unit,
            asksSimplerBeside: Boolean,
            onDismiss: (() -> Unit)?,
        ) = conversation(
            context,
            if (asksSimplerBeside) suggestions.filterNot { it == simpler } else suggestions,
            first?.let { ask -> simpler?.let { TutorOffer(it, asked = ask == FirstAsk.Simpler) } },
            onFirstTaken,
            onDismiss,
        )
    }
}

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
