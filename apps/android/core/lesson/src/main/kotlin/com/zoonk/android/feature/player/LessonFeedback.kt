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
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.assignmentReasons
import com.zoonk.android.feature.activities.choiceId
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.links
import com.zoonk.android.feature.audio.DisputedVerdict
import com.zoonk.android.feature.audio.SaidItRight
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.disputeVerdictFocus
import com.zoonk.android.feature.audio.rememberDisputeFocus
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.isLanguageStep
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.language.ExerciseContent
import com.zoonk.android.feature.player.language.ReplyLine
import com.zoonk.android.feature.player.language.Romanization
import com.zoonk.android.feature.player.language.replyLines
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.AnswerCorrection
import com.zoonk.android.feature.player.model.AnswerKeyPoint
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.boardExplains
import com.zoonk.android.ui.components.AnswerDiffPart
import com.zoonk.android.ui.components.AnswerFix
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictCount
import com.zoonk.android.ui.components.VerdictExplainRow
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.VerdictReasonText
import com.zoonk.android.ui.components.VerdictSave
import com.zoonk.android.ui.components.VerdictSaveMark
import com.zoonk.android.ui.components.VerdictStreak
import com.zoonk.android.ui.components.diffAnswer
import com.zoonk.android.ui.components.placeCorrections
import com.zoonk.android.ui.components.verdictReason
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentMatchPairsValue as MatchPairsContent

enum class Verdict(
    val label: Int,
    val tone: FeedbackTone,
) {
    Almost(R.string.player_verdict_almost, FeedbackTone.Almost),
    Correct(R.string.player_verdict_correct, FeedbackTone.Right),
    ForTeacher(R.string.player_verdict_for_teacher, FeedbackTone.Neutral),
    Guess(R.string.player_verdict_guess, FeedbackTone.Neutral),
    GuessRight(R.string.player_verdict_guess_right, FeedbackTone.Right),
    Incorrect(R.string.player_verdict_incorrect, FeedbackTone.Wrong),
    NotCounted(R.string.audio_not_counted, FeedbackTone.Neutral),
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
        result.disputed -> Verdict.NotCounted
        kind == StepKind.Hook -> if (result.isCorrect) Verdict.GuessRight else Verdict.Guess
        result.waitsForTeacher -> Verdict.ForTeacher
        !result.checked -> if (result.answerText == null) Verdict.SampleAnswer else Verdict.Unchecked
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
    val conversation: List<ReplyLine> = emptyList(),
) {
    val verdict: Verdict get() = verdictOf(step.kind, result)

    /** Main's `isSolution`: the learner asked for a code exercise's working code, which counts as a miss but isn't one to show. */
    val isSolution: Boolean get() = (answer as? LessonAnswer.Activity)?.answer.isRevealed

    val tone: FeedbackTone get() = if (isSolution) FeedbackTone.Neutral else verdict.tone
}

fun LessonPlayerState.shownVerdict(
    cantTalk: Boolean,
    cantListen: Boolean,
): ShownVerdict? {
    val step = currentStep ?: return null
    if (phase == LessonPhase.Completed) return null
    // A tool says what its own try did.
    if (missedTry != null && step.practice != null) return null
    // Only the learner's own ear judged it.
    if (answers[step.id] == LessonAnswer.Said) return null
    val result = missedTry ?: results[step.id]?.takeIf { phase == LessonPhase.Feedback } ?: return null
    if (step.practice != null && !result.checked) return null
    val shown = shownStep(step, cantTalk, cantListen)
    val sample =
        if (step.content is StepContent.SpokenAnswer && !result.checked && result.answerText == null && step.id !in answers) {
            when (val content = shown.content) {
                is StepContent.Language -> {
                    content.exercise
                        .toExercise()
                        ?.sentence
                        ?.translation
                }

                is StepContent.SpokenAnswer -> {
                    content.content.targetText
                }

                else -> {
                    null
                }
            }
        } else {
            null
        }
    return ShownVerdict(
        shown,
        answers[step.id],
        sample?.let { result.copy(correctAnswer = it) } ?: result,
        fixing = missedTry != null,
        conversation = replyLines(step, includeAnswer = true),
    )
}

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

private val SENTENCE_KINDS =
    setOf(StepKind.FillBlank, StepKind.Listening, StepKind.Reading, StepKind.Reply, StepKind.SpokenAnswer, StepKind.TypedAnswer)

private val BUILT_KINDS = setOf(StepKind.Listening, StepKind.Reading, StepKind.Reply)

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

private fun ShownVerdict.placedCorrections(): List<AnswerDiffPart>? =
    (if (step.kind in SENTENCE_KINDS) writtenAnswer() else null)
        ?.takeIf { result.corrections.isNotEmpty() }
        ?.let { answer -> placeCorrections(answer, result.corrections.map { AnswerFix(it.wrong, it.right) }) }

private fun ShownVerdict.missAnswer(): BarAnswer? {
    val written = if (step.kind in SENTENCE_KINDS) writtenAnswer() else null
    placedCorrections()?.let { return BarAnswer.Diff(it) }

    val correct = result.correctAnswer
    if (correct != null && correct.length <= StepResult.BAR_ANSWER_LENGTH) {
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
        fixing || step.kind == StepKind.MatchColumns || result.disputed -> null
        !result.checked -> result.correctAnswer?.takeIf { it.length <= StepResult.BAR_ANSWER_LENGTH }?.let(BarAnswer::Text)
        result.isCorrect -> result.spelling?.let(BarAnswer::Text)
        else -> missAnswer()
    }

/** Main's `getAnswerRomanization`: how the right answer sounds, for a learner who can't read its script yet. */
internal fun ShownVerdict.answerRomanization(): String? {
    val correct = result.correctAnswer ?: return null
    if (step.kind == StepKind.Listening) return null
    val exercise = (step.content as? StepContent.Language)?.exercise?.toExercise() ?: return null
    return when (val content = exercise.content) {
        is ExerciseContent.MultipleChoice -> {
            content.content.options
                .firstOrNull { it.text == correct }
                ?.romanization
        }

        is ExerciseContent.FillBlank -> {
            content.content.romanizations?.get(correct)
        }

        else -> {
            exercise.sentence?.takeIf { it.sentence == correct }?.romanization
                ?: exercise.word?.takeIf { it.word == correct }?.romanization
        }
    }
}

/** The corrections the answer doesn't already show in the learner's own sentence. */
fun ShownVerdict.unplacedCorrections(): List<AnswerCorrection> =
    if (barAnswer() is BarAnswer.Diff && placedCorrections() != null) emptyList() else result.corrections

private val ShownVerdict.countsFirstTries: Boolean
    get() = (step.content as? StepContent.Activity)?.content is MatchPairsContent

fun ShownVerdict.verdictCount(): Pair<Int, Int>? {
    if (fixing || !result.checked || result.isCorrect || result.disputed) return null
    val points = result.keyPoints
    val count =
        when {
            points != null -> {
                points.count(AnswerKeyPoint::met) to points.size
            }

            countsFirstTries -> {
                val expected = result.expected.assignmentPairs ?: return null
                val activity = (answer as? LessonAnswer.Activity)?.answer ?: return null
                val first = activity.assignmentPairs ?: activity.links?.asReversed()?.toMap() ?: return null
                expected.count { (item, place) -> first[item] == place } to expected.size
            }

            else -> {
                return null
            }
        }
    return count.takeIf { (right, total) -> total > 1 && right < total }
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

private data class PickedChoice(
    val text: String,
    val rightText: String?,
    val rightReason: String?,
)

private fun ShownVerdict.pickedChoice(): PickedChoice? =
    when (val content = step.content) {
        is StepContent.Check -> {
            val options = content.content.options
            val right = options.firstOrNull { it.isCorrect }
            val picked = options.firstOrNull { it.id == (answer as? LessonAnswer.Check)?.optionId }
            picked?.let { PickedChoice(it.text, right?.text, right?.reason) }
        }

        is StepContent.Activity -> {
            val options = (content.frame.check as? ChoiceCheckValue)?.value?.options.orEmpty()
            val right = options.firstOrNull { it.isCorrect }
            val picked = options.firstOrNull { it.id == (answer as? LessonAnswer.Activity)?.answer.choiceId }
            picked?.let { PickedChoice(it.text, right?.text, right?.reason) }
        }

        is StepContent.Language -> {
            val options = (content.exercise.toExercise()?.content as? ExerciseContent.MultipleChoice)?.content?.options.orEmpty()
            val right = options.firstOrNull { it.isCorrect }
            val picked = options.firstOrNull { it.id == (answer as? LessonAnswer.MultipleChoice)?.optionId }
            picked?.let { PickedChoice(it.text, right?.text, right?.feedback?.trim()) }
        }

        else -> {
            null
        }
    }

internal fun ShownVerdict.pickedText(): String? = result.answerText ?: pickedChoice()?.text

/** Main's `getRightReason`: a miss's feedback is about the learner's pick, so under the right answer it would read as false. */
internal fun ShownVerdict.rightReason(): String? {
    if (result.isCorrect || !result.checked) return null
    val choice = pickedChoice() ?: return null
    return choice.rightReason?.takeIf { it.isNotEmpty() && choice.rightText == result.correctAnswer && it != result.feedback }
}

private fun ShownVerdict.barReason(language: String): VerdictReasonText {
    val board = (step.content as? StepContent.Activity)?.content
    if (!fixing && result.checked && !result.isCorrect && board is CategorizeContent) {
        val placed = (answer as? LessonAnswer.Activity)?.answer.assignmentPairs
        val expected = result.expected.assignmentPairs
        if (placed != null && expected != null) {
            val miss =
                board.value.fields.items
                    .firstOrNull { placed[it.id] != expected[it.id] }
            if (miss != null) {
                return VerdictReasonText(
                    more = false,
                    reason = result.expected.assignmentReasons?.get(miss.id) ?: miss.why,
                    quote = miss.text,
                )
            }
        }
    }
    if (!fixing && result.checked && step.practice != null && (step.content as? StepContent.Activity)?.frame?.template == "formulaModel") {
        return VerdictReasonText(more = false, reason = result.feedback)
    }
    return verdictReason(barFeedback(), language)
}

private fun ShownVerdict.barFeedback(): String? {
    if (fixing) return null
    if (!result.checked) return result.feedback.takeIf { result.answerText == null }
    // The note says what the learner just showed they know, or argues with another right line.
    if (result.isCorrect && (step.isLanguageStep || step.kind == StepKind.SpokenAnswer)) return null
    return rightReason() ?: result.feedback
}

private fun String.reveals(answer: String): Boolean {
    if (!startsWith(answer)) return false
    val rest = drop(answer.length)
    return rest.isEmpty() || (rest.first() in ".!?。！？" && (rest.length == 1 || rest[1].isWhitespace()))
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
    asksWhy: Boolean = true,
): Boolean {
    if (fixing || result.disputed) return false
    val answer = barAnswer()
    val more = barReason(language).more
    val inlineSample = step.kind == StepKind.TypedAnswer && verdict == Verdict.SampleAnswer
    val longAnswer = result.correctAnswer != null && answer !is BarAnswer.Text && !inlineSample

    return more ||
        (longAnswer && !result.isCorrect && answer !is BarAnswer.Diff) ||
        (result.isCorrect && result.correctAnswer != null) ||
        unplacedCorrections().isNotEmpty() ||
        result.shownKeyPoints() != null ||
        rightReason() != null ||
        step.content.wordHints != null ||
        step.kind == StepKind.Reply ||
        (asksWhy && canAskWhy()) ||
        boardMisses ||
        step.boardExplains(this.answer, result) ||
        recap ||
        (!step.isLanguageStep && step.citation != null)
}

data class ResultNext(
    val save: VerdictSave?,
    val willReturn: Boolean,
)

internal val StepResult.save: VerdictSave? get() = VerdictSave.Saved.takeIf { savedMistake && !isCorrect && !disputed }

fun resultNext(
    state: LessonPlayerState,
    stepId: String,
    result: StepResult,
): ResultNext =
    ResultNext(
        save = result.save,
        willReturn = !result.disputed && state.queue.drop(state.position + 1).contains(stepId),
    )

/**
 * The lesson's verdict for the bottom bar's band (main's `LessonVerdict`): the small label, the right answer on a miss as its
 * heaviest line, one reason, and the row that opens Explain ([onExplain]) when Explain says more, which takes focus back when
 * Explain closes ([explainFocus]). A wrong spoken take that can still be disputed ([dispute]) ends the label's line with "I said it
 * right"; once disputed, the bar is "Not counted" and its ask for the recording.
 */
@Composable
fun LessonVerdict(
    shown: ShownVerdict,
    next: ResultNext?,
    hyperdriveStreak: Int?,
    language: String,
    onExplain: (() -> Unit)?,
    explainFocus: FocusRequester? = null,
    listenAgain: Boolean = false,
    visibleAnswer: String? = null,
    dispute: TakeDispute? = null,
    onDispute: () -> Unit = {},
    onSendRecording: () -> Unit = {},
) {
    val result = shown.result
    val disputeFocus = rememberDisputeFocus(dispute)
    if (result.disputed) {
        DisputedVerdict(dispute, disputeFocus, onSendRecording)
        return
    }
    val comesBack = if (next?.willReturn == true && !shown.fixing) stringResource(R.string.player_comes_back_at_end) else null
    if (shown.isSolution) {
        SolutionVerdict(shown, comesBack, language, onExplain, explainFocus)
        return
    }
    // The screen itself shows the line, with what went wrong marked in it.
    val answer = shown.barAnswer().takeUnless { shown.step.content is StepContent.SpokenAnswer }
    val unchecked =
        when {
            result.checked || result.answerText == null || result.waitsForTeacher -> null

            // A line built from tiles shows the right one alone: the learner just goes on.
            shown.step.kind in BUILT_KINDS && result.correctAnswer != null -> null

            result.correctAnswer == null -> stringResource(R.string.player_unchecked_updated)

            else -> stringResource(R.string.player_unchecked_already_checked)
        }
    val feedback = shown.barReason(language)
    val reason = feedback.reason
    val revealed = shown.step.kind == StepKind.Hook && answer is BarAnswer.Text && reason?.reveals(answer.text) == true
    val count = shown.verdictCount()
    val save = next?.save.takeUnless { shown.fixing }

    VerdictBar(shown.tone) {
        VerdictHeader(
            word = stringResource(shown.verdict.label),
            modifier =
                (if (comesBack == null) Modifier else Modifier.semantics { stateDescription = comesBack })
                    .disputeVerdictFocus(dispute, disputeFocus),
            action = { SaidItRight(dispute.takeIf { !shown.fixing }, disputeFocus, onDispute) },
        ) {
            when {
                count != null || save != null -> {
                    count?.let { (right, total) ->
                        VerdictCount(
                            right,
                            total,
                            spokenPrefix = if (shown.countsFirstTries) stringResource(R.string.player_first_try) else null,
                        )
                    }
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
                if (!revealed && (!result.checked || answer.text != visibleAnswer)) VerdictAnswer(answer.text)
            }

            null -> {}
        }
        if (answer != null && !revealed && result.correctAnswer != visibleAnswer) Romanization(shown.answerRomanization())

        if (listenAgain) VerdictReason(stringResource(R.string.player_listen_again))
        unchecked?.let { VerdictReason(it) }
        reason?.takeIf { unchecked == null }?.let {
            VerdictReason(
                it,
                inExplain = onExplain != null && !revealed,
                quote =
                    feedback.quote?.let { card ->
                        stringResource(R.string.activities_reasoning_quote, card)
                    },
            )
        }
        onExplain?.let { VerdictExplainRow(it, if (explainFocus == null) Modifier else Modifier.focusRequester(explainFocus)) }
    }
}

/** Main's verdict on the Solution: no word and no answer, only the check's reason in the neutral band, and Explain. */
@Composable
private fun SolutionVerdict(
    shown: ShownVerdict,
    comesBack: String?,
    language: String,
    onExplain: (() -> Unit)?,
    explainFocus: FocusRequester?,
) {
    val reason = verdictReason(shown.result.feedback, language).reason
    VerdictBar(FeedbackTone.Neutral) {
        // TalkBack hears that the screen comes back where the bar has no word to carry it.
        reason?.let {
            VerdictReason(
                it,
                if (comesBack == null) Modifier else Modifier.semantics { stateDescription = comesBack },
                inExplain = onExplain != null,
            )
        }
        onExplain?.let { VerdictExplainRow(it, if (explainFocus == null) Modifier else Modifier.focusRequester(explainFocus)) }
    }
}
