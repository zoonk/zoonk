package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.choiceId
import com.zoonk.android.feature.player.engine.isLanguageStep
import com.zoonk.android.feature.player.language.WordHintsView
import com.zoonk.android.feature.player.model.AnswerKeyPoint
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.ActivityExplainParts
import com.zoonk.android.feature.player.steps.LessonCitation
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.player.steps.splitQuestionData
import com.zoonk.android.ui.components.AnswerDiffKind
import com.zoonk.android.ui.components.AnswerDiffText
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DiffKind
import com.zoonk.android.ui.components.DiffLine
import com.zoonk.android.ui.components.DiffLines
import com.zoonk.android.ui.components.FirstLineIcon
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.richtext.FeedbackLine
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.richLine
import kotlinx.coroutines.flow.first

private fun LessonStep.question(): String? {
    if (isLanguageStep) return null
    return when (val content = content) {
        is StepContent.Activity -> content.frame.prompt
        is StepContent.Check -> splitQuestionData(content.content.question).second
        is StepContent.TypedAnswer -> splitQuestionData(content.content.question).second
        is StepContent.Guess -> splitQuestionData(content.content.question).second
        else -> null
    }
}

/** A word or a number is Explain's title; a sentence reads at the bar's own answer size. */
private const val TITLE_LENGTH = 40

/**
 * Everything a verdict leaves out of the bar, for Explain (main's `LessonExplain`): the question, the answer in full, the whole
 * reason, the points a written answer made and missed, the pairs first confused ([boardMisses]), the word's hints, why this
 * answer misses ([explainAnswer]), the lesson's own screen ([recap]) and its source. The buddy's ask stays the bar's. [asked] is
 * the question in sight right above it, which it then doesn't repeat.
 */
@Composable
fun LessonExplain(
    shown: ShownVerdict,
    boardMisses: (@Composable () -> Unit)?,
    recap: @Composable () -> Unit,
    explainAnswer: @Composable () -> Unit,
    asked: Boolean = false,
) {
    val result = shown.result
    val step = shown.step
    val reading = MaterialTheme.typography.bodyLarge

    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        val asks = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
        step.question()?.takeUnless { asked }?.let { RichInlineText(it, style = asks) }

        val answer = shown.barAnswer()
        val right = result.correctAnswer.takeIf { result.checked && !result.isCorrect }
        val answerStyle = MaterialTheme.typography.titleLarge
        if (answer is BarAnswer.Diff) {
            val said = answer.parts.filter { it.kind != AnswerDiffKind.Wrong }.joinToString("") { it.text }
            val yours = stringResource(R.string.player_correction_yours)
            val correct = stringResource(R.string.player_correction_right)
            val changes =
                answer.parts.mapNotNull { part ->
                    when (part.kind) {
                        AnswerDiffKind.Same -> null
                        AnswerDiffKind.Wrong -> stringResource(R.string.diff_line_spoken, yours, part.text)
                        AnswerDiffKind.Right -> stringResource(R.string.diff_line_spoken, correct, part.text)
                    }
                }
            // What the sentence strikes and puts in its place, which its spoken right answer leaves out.
            val description = (listOf(stringResource(R.string.questions_right_answer, said)) + changes).joinToString(". ")
            AnswerDiffText(answer.parts, Modifier.clearAndSetSemantics { contentDescription = description }, style = answerStyle)
        } else if (right != null) {
            val line = richLine(right)
            val description = stringResource(R.string.questions_right_answer, line.spoken ?: line.text.text)
            RichText(
                text = right,
                modifier = Modifier.semantics { contentDescription = description },
                style = if (right.length > TITLE_LENGTH) answerStyle else MaterialTheme.typography.headlineLarge,
            )
        }

        if (result.isCorrect && result.checked) {
            result.correctAnswer?.let { FeedbackLine(R.string.player_also_correct_label, richLine(it)) }
        }
        if (!result.checked) result.correctAnswer?.let { RichText(it, style = reading) }

        result.spelling?.let { FeedbackLine(R.string.player_spelled, richLine(it)) }

        val corrections = shown.unplacedCorrections()
        if (corrections.isNotEmpty()) {
            DiffLines(
                lines = corrections.flatMap { listOf(DiffLine(DiffKind.Removed, it.wrong), DiffLine(DiffKind.Added, it.right)) },
                added = stringResource(R.string.player_correction_right),
                removed = stringResource(R.string.player_correction_yours),
            )
        }

        result.shownKeyPoints()?.let { KeyPoints(it) }
        val rightReason = shown.rightReason()
        rightReason?.let { RichText(it, style = reading) }
        result.feedback?.takeIf { result.checked || result.answerText == null }?.let { feedback ->
            val content = (step.content as? StepContent.Activity)?.frame
            val check = content?.check as? com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue
            val pickedId = (shown.answer as? LessonAnswer.Activity)?.answer.choiceId
            val picked =
                result.answerText ?: check
                    ?.value
                    ?.options
                    ?.firstOrNull { it.id == pickedId }
                    ?.text
            if (rightReason != null && picked != null) {
                Labeled(stringResource(R.string.player_your_answer)) {
                    RichText(picked, style = reading)
                    RichText(feedback, style = reading)
                }
            } else {
                RichText(feedback, style = reading)
            }
        }

        boardMisses?.invoke()
        ActivityExplainParts(step, shown.answer, result)
        (step.content as? StepContent.Language)?.wordHints?.let { WordHintsView(it) }
        if (shown.canAskWhy()) explainAnswer()
        recap()
        step.citation?.takeIf { !step.isLanguageStep }?.let { LessonCitation(it) }
    }
}

@Composable
private fun Labeled(
    label: String,
    content: @Composable () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleSmall)
        content()
    }
}

/** Main's "Explain my answer": after a failure or a limit the button stays, so the learner can ask again. */
@Composable
fun ExplainAnswer(
    explanation: AnswerExplanation?,
    onExplain: () -> Unit,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
) {
    val loading = explanation == AnswerExplanation.Loading

    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (explanation is AnswerExplanation.Explained) {
            Labeled(stringResource(R.string.player_explain_answer_title)) {
                RichText(text = explanation.text, style = MaterialTheme.typography.bodyLarge)
            }
        } else {
            OutlinedButton(
                busy = loading,
                onClick = onExplain,
                leadingIcon = { ButtonIcon(R.drawable.ic_lightbulb) },
            ) {
                Text(stringResource(R.string.player_explain_answer))
            }
        }

        when (explanation) {
            AnswerExplanation.Failed -> {
                Text(
                    stringResource(R.string.player_explain_answer_failed),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }

            is AnswerExplanation.Refused -> {
                LimitNotice(explanation.limit, LimitSubject.Explanations, onCreateAccount, onSubscribe)
            }

            else -> {}
        }
    }
}

@Composable
private fun KeyPoints(keyPoints: List<AnswerKeyPoint>) {
    val met = keyPoints.count { it.met }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = pluralStringResource(R.plurals.player_key_points, keyPoints.size, count(met), count(keyPoints.size)),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.titleSmall,
        )
        keyPoints.forEach { point ->
            val line = richLine(point.text)
            val described =
                stringResource(
                    if (point.met) R.string.player_stated else R.string.verdict_missing,
                    line.spoken ?: line.text.text,
                )
            Row(Modifier.clearAndSetSemantics { contentDescription = described }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FirstLineIcon(
                    if (point.met) R.drawable.ic_check else R.drawable.ic_remove,
                    MaterialTheme.typography.bodyMedium,
                    16.dp * glyphScale(),
                    tint = if (point.met) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
                RichInlineText(
                    text = point.text,
                    modifier = Modifier.alignByBaseline(),
                    style =
                        MaterialTheme.typography.bodyMedium.copy(
                            color = if (point.met) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                        ),
                )
            }
        }
    }
}

@Immutable
sealed interface AnswerExplanation {
    data object Loading : AnswerExplanation

    data class Explained(
        val text: String,
    ) : AnswerExplanation

    data class Refused(
        val limit: Limit,
    ) : AnswerExplanation

    data object Failed : AnswerExplanation
}
