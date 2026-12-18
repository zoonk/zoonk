package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.choiceId
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.interaction
import com.zoonk.android.feature.activities.links
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.reasoning.SourcedQuote
import com.zoonk.android.feature.activities.timelineHits
import com.zoonk.android.feature.audio.DisputedVerdict
import com.zoonk.android.feature.audio.SaidItRight
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.disputeVerdictFocus
import com.zoonk.android.feature.audio.rememberDisputeFocus
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.challengeNames
import com.zoonk.android.feature.player.engine.fillChallengeNames
import com.zoonk.android.feature.player.engine.isLanguageStep
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.engine.verdict
import com.zoonk.android.feature.player.language.ExerciseContent
import com.zoonk.android.feature.player.language.ReplyLine
import com.zoonk.android.feature.player.language.replyLines
import com.zoonk.android.feature.player.language.toExercise
import com.zoonk.android.feature.player.model.AnswerCorrection
import com.zoonk.android.feature.player.model.AnswerKeyPoint
import com.zoonk.android.feature.player.model.ChallengeChoice
import com.zoonk.android.feature.player.model.ChallengeStepContent
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.steps.LocalChallengeTeam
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
import com.zoonk.android.ui.components.VerdictSave
import com.zoonk.android.ui.components.VerdictSaveMark
import com.zoonk.android.ui.components.VerdictStreak
import com.zoonk.android.ui.components.diffAnswer
import com.zoonk.android.ui.components.placeCorrections
import com.zoonk.android.ui.components.verdictReason
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMathAnswer
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpectedAnswer
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentMatchPairsValue as MatchPairsContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentStepSolverValue as StepSolverContent

enum class Verdict(
    val label: Int,
    val tone: FeedbackTone,
) {
    Almost(R.string.player_verdict_almost, FeedbackTone.Almost),
    Correct(R.string.player_verdict_correct, FeedbackTone.Right),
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

@Composable
fun ChallengeVerdict(
    choice: ChallengeChoice,
    content: ChallengeStepContent,
) {
    val names = challengeNames(content.team, LocalChallengeTeam.current)
    val verdict = choice.verdict
    VerdictBar(verdict.tone) {
        VerdictHeader(stringResource(verdict.label))
        if (verdict != Verdict.Correct) choice.note.example?.let { VerdictAnswer(fillChallengeNames(it, names)) }
        VerdictReason(fillChallengeNames(choice.note.text, names))
    }
}

fun LessonPlayerState.shownVerdict(
    cantTalk: Boolean,
    cantListen: Boolean,
): ShownVerdict? {
    val step = currentStep ?: return null
    if (step.kind == StepKind.Challenge || phase == LessonPhase.Completed) return null
    val result = missedTry ?: results[step.id]?.takeIf { phase == LessonPhase.Feedback } ?: return null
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

/** The corrections the answer doesn't already show in the learner's own sentence. */
fun ShownVerdict.unplacedCorrections(): List<AnswerCorrection> =
    if (barAnswer() is BarAnswer.Diff && placedCorrections() != null) emptyList() else result.corrections

private fun countArrangement(
    answer: LessonStepAnswerActivityAnswer,
    expected: ActivityExpectedAnswer,
): Pair<Int, Int>? =
    when {
        expected is ActivityExpectedAnswer.ActivityExpectedAssignmentValue -> {
            val pairs = expected.value.pairs
            val firstTries = answer.assignmentPairs ?: answer.links?.asReversed()?.toMap()
            firstTries?.let { tried -> pairs.count { (item, place) -> tried[item] == place } to pairs.size }
        }

        expected is ActivityExpectedAnswer.ActivityExpectedTimelineValue -> {
            val targets = expected.value.targets
            timelineHits(answer, targets)?.let { it.size to targets.size }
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
    if (fixing || !result.checked || result.isCorrect || result.disputed) return null
    if ((step.content as? StepContent.Activity)?.content is CategorizeContent) return null
    val points = result.keyPoints
    val expected = result.expected.interaction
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
    if (result.isCorrect || !result.checked) return null
    val picked = (answer as? LessonAnswer.Activity)?.answer is LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerChoiceValue
    val right = check.value.options.firstOrNull { it.isCorrect }
    return right?.reason?.takeIf { picked && right.text == result.correctAnswer && it != result.feedback }
}

private fun ShownVerdict.barFeedback(): String? {
    if (fixing) return null
    if (!result.checked) return result.feedback.takeIf { result.answerText == null }
    if (step.kind == StepKind.Reply && result.isCorrect && result.correctAnswer != null) return null
    val board = (step.content as? StepContent.Activity)?.content as? CategorizeContent
    val placed = (answer as? LessonAnswer.Activity)?.answer.assignmentPairs
    val expected = result.expected.assignmentPairs
    if (!result.isCorrect && board != null && placed != null && expected != null) {
        return board.value.fields.items
            .firstOrNull { placed[it.id] != expected[it.id] }
            ?.why ?: result.feedback
    }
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
): Boolean {
    if (fixing || result.disputed) return false
    val answer = barAnswer()
    val more = verdictReason(result.feedback, language).more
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
        canAskWhy() ||
        boardMisses ||
        step.boardExplains(this.answer, result) ||
        recap ||
        (!step.isLanguageStep && step.citation != null)
}

data class ResultNext(
    val save: VerdictSave?,
    val willReturn: Boolean,
)

fun resultNext(
    state: LessonPlayerState,
    stepId: String,
    result: StepResult,
): ResultNext =
    ResultNext(
        save = VerdictSave.Saved.takeIf { result.savedMistake && !result.isCorrect && !result.disputed },
        willReturn = !result.isCorrect && !result.disputed && state.queue.drop(state.position + 1).contains(stepId),
    )

/** A situation's move has no verdict: the band says what it causes. A picked option stays marked above, so only a move made with another control is named again. */
@Composable
fun DecisionOutcome(
    step: LessonStep,
    answer: LessonAnswer,
) {
    VerdictBar(FeedbackTone.Neutral) {
        when (val content = step.content) {
            is StepContent.Guess -> {
                val id = (answer as? LessonAnswer.Hook)?.optionId
                val move = content.content.options.find { it.id == id } ?: return@VerdictBar
                move.consequence?.let { consequence ->
                    VerdictReason(consequence.text)
                    consequence.quote?.let {
                        Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            SourcedQuote(it.text, it.source, it.limit)
                        }
                    }
                }
            }

            is StepContent.Activity -> {
                val picked = (answer as? LessonAnswer.Activity)?.answer ?: return@VerdictBar
                when (val check = content.frame.check) {
                    is ActivityCheck.ActivityCheckChoiceValue -> {
                        val option = check.value.options.find { it.id == picked.choiceId } ?: return@VerdictBar
                        VerdictReason(option.reason)
                    }

                    is ActivityCheck.ActivityCheckNumericValue -> {
                        picked.numericValue?.let {
                            RichText(
                                formatMathAnswer(it, currentLocale(), check.value.unit),
                                style = MaterialTheme.typography.titleMedium,
                            )
                        }
                        VerdictReason(check.value.explanation)
                    }

                    is ActivityCheck.ActivityCheckInteractionValue -> {
                        VerdictReason(check.value.explanation)
                    }

                    else -> {
                        return@VerdictBar
                    }
                }
            }

            else -> {
                return@VerdictBar
            }
        }
    }
}

/**
 * The lesson's verdict for the bottom bar's band (main's `LessonVerdict`): the small label, the right answer on a miss as its
 * heaviest line, one reason, and the row that opens Explain ([onExplain]) when Explain says more, which takes focus back when
 * Explain closes ([explainFocus]). With [whole], what Explain holds follows it on the same card, so it keeps only its line and
 * what Explain doesn't say. A wrong spoken take that can still be disputed ([dispute]) ends the label's line with "I said it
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
    whole: Boolean = false,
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
        SolutionVerdict(shown, comesBack, language, onExplain, explainFocus, whole)
        return
    }
    val answer = if (whole) null else shown.barAnswer()
    val unchecked =
        when {
            result.checked || result.answerText == null -> null
            shown.step.kind == StepKind.Reply && result.correctAnswer != null -> null
            result.correctAnswer == null -> stringResource(R.string.player_unchecked_updated)
            else -> stringResource(R.string.player_unchecked_already_checked)
        }
    val reason = verdictReason(shown.barFeedback().takeUnless { whole }, language).reason
    val revealed = shown.step.kind == StepKind.Hook && answer is BarAnswer.Text && reason?.reveals(answer.text) == true
    val count = shown.verdictCount()
    val activity = (shown.step.content as? StepContent.Activity)?.content
    val firstTry = activity is MatchPairsContent || activity is StepSolverContent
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
                        VerdictCount(right, total, spokenPrefix = if (firstTry) stringResource(R.string.player_first_try) else null)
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

        if (listenAgain) VerdictReason(stringResource(R.string.player_listen_again))
        unchecked?.let { VerdictReason(it) }
        reason?.takeIf { unchecked == null }?.let { VerdictReason(it, inExplain = onExplain != null && !revealed) }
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
    whole: Boolean,
) {
    val reason = verdictReason(shown.result.feedback.takeUnless { whole }, language).reason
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
