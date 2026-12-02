package com.zoonk.android.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.isLanguageStep
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.language.ExerciseContent
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.AnswerKeyPoint
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.ui.components.AnswerDiffPart
import com.zoonk.android.ui.components.AnswerFix
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictCount
import com.zoonk.android.ui.components.VerdictExplainRow
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.VerdictSave
import com.zoonk.android.ui.components.VerdictSaveMark
import com.zoonk.android.ui.components.VerdictStreak
import com.zoonk.android.ui.components.diffAnswer
import com.zoonk.android.ui.components.placeCorrections
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityExpectedAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import java.text.BreakIterator
import java.util.Locale

internal enum class Verdict(
    val label: Int,
    val tone: FeedbackTone,
) {
    Almost(R.string.player_verdict_almost, FeedbackTone.Almost),
    Correct(R.string.player_verdict_correct, FeedbackTone.Right),
    Guess(R.string.player_verdict_guess, FeedbackTone.Neutral),
    GuessRight(R.string.player_verdict_guess_right, FeedbackTone.Right),
    Incorrect(R.string.player_verdict_incorrect, FeedbackTone.Wrong),
    SampleAnswer(R.string.player_verdict_sample_answer, FeedbackTone.Neutral),
    Typo(R.string.player_verdict_typo, FeedbackTone.Right),
    Unchecked(R.string.player_verdict_unchecked, FeedbackTone.Neutral),
}

/**
 * Main's verdict: an answer the server didn't check is never right or wrong, whatever the step's kind; only
 * "I don't know yet" shows its sample instead.
 */
internal fun verdictOf(
    kind: StepKind,
    result: StepResult,
): Verdict =
    when {
        kind == StepKind.Hook -> if (result.isCorrect) Verdict.GuessRight else Verdict.Guess
        !result.checked -> if (result.answerText == null && result.correctAnswer != null) Verdict.SampleAnswer else Verdict.Unchecked
        result.isCorrect -> if (result.spelling != null) Verdict.Typo else Verdict.Correct
        (result.score ?: 0.0) > 0 -> Verdict.Almost
        else -> Verdict.Incorrect
    }

/**
 * A check's verdict on the screen in view (main's `ShownVerdict`). [fixing] is a first miss the learner fixes themselves: the
 * verdict alone, with the answer still hidden.
 */
@Immutable
data class ShownVerdict(
    val step: LessonStep,
    val answer: LessonAnswer?,
    val result: StepResult,
    val fixing: Boolean,
) {
    internal val verdict: Verdict get() = verdictOf(step.kind, result)
    val tone: FeedbackTone get() = verdict.tone
}

/** The verdict the bar shows, if any: a challenge ends on its own debrief, so it has none. */
fun LessonPlayerState.shownVerdict(
    cantTalk: Boolean,
    cantListen: Boolean,
): ShownVerdict? {
    val step = currentStep ?: return null
    if (step.kind == StepKind.Challenge || phase == LessonPhase.Completed) return null
    val shown = shownStep(step, cantTalk, cantListen)
    missedTry?.let { return ShownVerdict(shown, answers[step.id], it, fixing = true) }
    val result = results[step.id]?.takeIf { phase == LessonPhase.Feedback } ?: return null
    return ShownVerdict(shown, answers[step.id], result, fixing = false)
}

/** What the bar's heaviest line says. */
@Immutable
sealed interface BarAnswer {
    data class Diff(
        val parts: List<AnswerDiffPart>,
    ) : BarAnswer

    data class Missing(
        val text: String,
    ) : BarAnswer

    data class Text(
        val text: String,
    ) : BarAnswer
}

/** Past this, a right answer is a passage to read in Explain, not the bar's one line. */
private const val ANSWER_LENGTH = 120

private val SENTENCE_KINDS = setOf(StepKind.FillBlank, StepKind.Listening, StepKind.Reading, StepKind.SpokenAnswer, StepKind.TypedAnswer)

private const val BLANK = "[BLANK]"

/** The sentence as the learner left it: a filled blank's words alone say nothing of where they went. */
private fun ShownVerdict.writtenAnswer(): String? {
    val filled = answer as? LessonAnswer.FillBlank
    val blank = ((step.content as? StepContent.Language)?.exercise?.toExercise()?.content as? ExerciseContent.FillBlank)?.content
    if (filled != null && blank != null) {
        return blank.template
            .split(BLANK)
            .mapIndexed { index, segment -> if (index == 0) segment else filled.userAnswers.getOrElse(index - 1) { "" } + segment }
            .joinToString("")
    }
    return result.answerText
}

private fun ShownVerdict.missAnswer(): BarAnswer? {
    val written = if (step.kind in SENTENCE_KINDS) writtenAnswer() else null
    val placed =
        written?.takeIf { result.corrections.isNotEmpty() }?.let { answer ->
            placeCorrections(answer, result.corrections.map { AnswerFix(it.wrong, it.right) })
        }
    if (placed != null) return BarAnswer.Diff(placed)

    val correct = result.correctAnswer
    if (correct != null && correct.length <= ANSWER_LENGTH) {
        return written?.let { diffAnswer(it, correct) }?.let(BarAnswer::Diff) ?: BarAnswer.Text(correct)
    }

    return result.keyPoints?.firstOrNull { !it.met }?.let { BarAnswer.Missing(it.text) }
}

/**
 * Main's `getBarAnswer`: on a miss the right answer, with the learner's slip struck in it where they wrote the sentence. A match
 * board marks each pair itself, so it has none.
 */
fun ShownVerdict.barAnswer(): BarAnswer? =
    when {
        fixing || step.kind == StepKind.MatchColumns -> null
        !result.checked -> result.correctAnswer?.takeIf { it.length <= ANSWER_LENGTH }?.let(BarAnswer::Text)
        result.isCorrect -> result.spelling?.let(BarAnswer::Text)
        else -> missAnswer()
    }

/** A verdict's one reason, and whether the feedback holds more, which Explain shows whole. */
@Immutable
data class VerdictReasonText(
    val more: Boolean,
    val reason: String?,
)

/** The longest reason that still reads as one line of thought under a verdict. */
private const val REASON_LENGTH = 160

private val BLOCK_START = Regex("^(?:[-*+] |\\d+[.)] |#{1,6} |\\||```|>|\\$\\$)")
private val PARAGRAPHS = Regex("\\n\\s*\\n")

private fun isBalanced(text: String): Boolean = listOf("$", "`", "**").all { mark -> (text.split(mark).size - 1) % 2 == 0 }

private fun firstSentence(
    text: String,
    language: String,
): String {
    val trimmed = text.trim()
    val breaks = BreakIterator.getSentenceInstance(Locale.forLanguageTag(language)).apply { setText(trimmed) }
    val end = breaks.next().takeIf { it != BreakIterator.DONE } ?: trimmed.length
    return trimmed.substring(0, end).trim()
}

/**
 * Main's `getVerdictReason`: the feedback when it is one short paragraph, otherwise its first sentence when that stands on its
 * own.
 */
fun verdictReason(
    feedback: String?,
    language: String,
): VerdictReasonText {
    val text = feedback?.trim().orEmpty()
    if (text.isEmpty()) return VerdictReasonText(more = false, reason = null)

    val paragraph = text.split(PARAGRAPHS).first()
    val plain = !BLOCK_START.containsMatchIn(paragraph) && '\n' !in paragraph
    if (!plain) return VerdictReasonText(more = true, reason = null)
    if (paragraph == text && text.length <= REASON_LENGTH) return VerdictReasonText(more = false, reason = text)

    val sentence = firstSentence(paragraph, language)
    return VerdictReasonText(more = true, reason = sentence.takeIf { it.length <= REASON_LENGTH && isBalanced(it) })
}

private fun countArrangement(
    answer: LessonStepAnswerActivityAnswer,
    expected: ActivityExpectedAnswer,
): Pair<Int, Int>? =
    when {
        answer is LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerAssignmentValue &&
            expected is ActivityExpectedAnswer.ActivityExpectedAssignmentValue -> {
            val pairs = expected.value.pairs
            pairs.count { (item, place) -> answer.value.pairs[item] == place } to pairs.size
        }

        answer is LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerOrderValue &&
            expected is ActivityExpectedAnswer.ActivityExpectedOrderValue -> {
            val ids = expected.value.ids
            ids.withIndex().count { (index, id) -> answer.value.ids.getOrNull(index) == id } to ids.size
        }

        answer is LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerLinksValue &&
            expected is ActivityExpectedAnswer.ActivityExpectedLinksValue -> {
            val made =
                answer.value.links
                    .map { it.from to it.to }
                    .toSet()
            val links = expected.value.links
            links.count { (it.from to it.to) in made } to links.size
        }

        else -> {
            null
        }
    }

/**
 * Main's `getVerdictCount`: how much of a missed answer was right, where it has parts the learner can count (a written answer's
 * key points, an arrangement's tiles, pairs or links). Null when it's all or nothing, or when every part was right.
 */
fun ShownVerdict.verdictCount(): Pair<Int, Int>? {
    if (fixing || result.isCorrect) return null
    val points = result.keyPoints
    val expected = (result.expected as? ActivityExpected.ActivityExpectedInteractionValue)?.value?.answer
    val activity = (answer as? LessonAnswer.Activity)?.answer
    val count =
        when {
            points != null -> points.count(AnswerKeyPoint::met) to points.size
            activity != null && expected != null -> countArrangement(activity, expected)
            else -> null
        }
    return count?.takeIf { (right, total) -> total > 1 && right < total }
}

/** Key points shown only when they agree with the verdict, as main does. */
internal fun StepResult.shownKeyPoints(): List<AnswerKeyPoint>? {
    val points = keyPoints ?: return null
    if (feedback == null || corrections.isNotEmpty()) return points
    return points.takeIf { all -> all.all { it.met } == isCorrect }
}

/** Only a wrong typed answer the server checked can be explained: the API explains no other kind. */
internal fun ShownVerdict.canAskWhy(): Boolean =
    step.kind == StepKind.TypedAnswer && result.checked && !result.isCorrect && !result.answerText.isNullOrBlank()

/** The right option's own reason, which a wrong pick's feedback doesn't give. */
internal fun ShownVerdict.rightReason(): String? {
    val content = step.content as? StepContent.Activity ?: return null
    val check = content.frame.check as? com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue ?: return null
    if (result.isCorrect) return null
    val picked = (answer as? LessonAnswer.Activity)?.answer is LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerChoiceValue
    val right = check.value.options.firstOrNull { it.isCorrect }
    return right?.reason?.takeIf { picked && it != result.feedback }
}

private val StepContent.wordHints get() =
    (this as? StepContent.Language)?.wordHints?.takeIf {
        !it.note.isNullOrBlank() ||
            !it.pronunciationTip.isNullOrBlank()
    }

/**
 * Main's `useExplains`: whether Explain has anything the bar doesn't already say. [boardMisses] are the pairs a match board's
 * learner first confused, [recap] the lesson's own screen.
 */
fun ShownVerdict.explains(
    language: String,
    boardMisses: Boolean,
    recap: Boolean,
): Boolean {
    if (fixing) return false
    val answer = barAnswer()
    val more = verdictReason(result.feedback, language).more
    val longAnswer = result.correctAnswer != null && result.checked && answer !is BarAnswer.Text
    val matchPairs = (step.content as? StepContent.Activity)?.frame?.template == "matchPairs"

    return more ||
        (longAnswer && !result.isCorrect && answer !is BarAnswer.Diff) ||
        (result.isCorrect && result.correctAnswer != null) ||
        result.corrections.isNotEmpty() ||
        result.shownKeyPoints() != null ||
        rightReason() != null ||
        step.content.wordHints != null ||
        canAskWhy() ||
        boardMisses ||
        (matchPairs && !result.isCorrect) ||
        recap ||
        (!step.isLanguageStep && step.citation != null)
}

/** Where a missed question goes next, said with the verdict: its own segment in the header draws it. */
data class ResultNext(
    val save: VerdictSave?,
    val willReturn: Boolean,
)

/** Where [stepId]'s checked [result] goes: a miss saved to the mistakes, and back later in the lesson. */
fun resultNext(
    state: LessonPlayerState,
    stepId: String,
    result: StepResult,
): ResultNext =
    ResultNext(
        save = VerdictSave.Saved.takeIf { result.savedMistake && !result.isCorrect },
        willReturn = !result.isCorrect && state.queue.drop(state.position + 1).contains(stepId),
    )

/**
 * The lesson's verdict for the bottom bar's band (main's `LessonVerdict`): the small label, the right answer on a miss as its
 * heaviest line, one reason, and the row that opens Explain ([onExplain]) when Explain says more, which takes focus back when
 * Explain closes ([explainFocus]). With [whole], what Explain holds follows it on the same card, so it keeps only its line and
 * what Explain doesn't say.
 */
@Composable
fun LessonVerdict(
    shown: ShownVerdict,
    next: ResultNext?,
    hyperdriveStreak: Int?,
    language: String,
    onExplain: (() -> Unit)?,
    explainFocus: FocusRequester? = null,
    whole: Boolean = false,
) {
    val result = shown.result
    val answer = if (whole) null else shown.barAnswer()
    val unchecked =
        when {
            result.checked || result.answerText == null -> null
            result.correctAnswer == null -> stringResource(R.string.player_unchecked_updated)
            else -> stringResource(R.string.player_unchecked_already_checked)
        }
    val reason = verdictReason(result.feedback.takeIf { !whole && !shown.fixing && result.checked }, language).reason
    val comesBack = if (next?.willReturn == true && !shown.fixing) stringResource(R.string.player_comes_back_at_end) else null
    val count = shown.verdictCount()
    val save = next?.save.takeUnless { shown.fixing }

    VerdictBar(shown.tone) {
        VerdictHeader(
            word = stringResource(shown.verdict.label),
            modifier = if (comesBack == null) Modifier else Modifier.semantics { stateDescription = comesBack },
        ) {
            when {
                count != null || save != null -> {
                    count?.let { (right, total) -> VerdictCount(stringResource(R.string.verdict_count_of, count(right), count(total))) }
                    save?.let { VerdictSaveMark(it) }
                }

                hyperdriveStreak != null -> {
                    VerdictStreak(hyperdriveStreak)
                }
            }
        }

        when (answer) {
            is BarAnswer.Diff -> {
                VerdictAnswer(answer.parts)
            }

            is BarAnswer.Missing -> {
                VerdictAnswer(answer.text, missing = true)
            }

            is BarAnswer.Text -> {
                VerdictAnswer(answer.text)
            }

            null -> {}
        }

        unchecked?.let { VerdictReason(it) }
        reason?.takeIf { unchecked == null }?.let { VerdictReason(it, inExplain = onExplain != null) }
        onExplain?.let { VerdictExplainRow(it, if (explainFocus == null) Modifier else Modifier.focusRequester(explainFocus)) }
    }
}
