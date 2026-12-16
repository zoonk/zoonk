package com.zoonk.android.feature.questions

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DiffKind
import com.zoonk.android.ui.components.DiffLine
import com.zoonk.android.ui.components.DiffLines
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.MistakeAnswer
import com.zoonk.android.ui.components.VerdictAnswer
import com.zoonk.android.ui.components.VerdictBar
import com.zoonk.android.ui.components.VerdictCount
import com.zoonk.android.ui.components.VerdictExplainRow
import com.zoonk.android.ui.components.VerdictHeader
import com.zoonk.android.ui.components.VerdictReason
import com.zoonk.android.ui.components.VerdictSave
import com.zoonk.android.ui.components.VerdictSaveMark
import com.zoonk.android.ui.components.VerdictStreak
import com.zoonk.android.ui.components.verdictReason
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMathAnswer
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.theme.ProvideLayoutDirection

/** A checked question, as the session's block, the notebook's practice and a duel's review hold it. */
@Immutable
data class CheckedQuestion(
    val question: Question,
    val answer: Answer,
    val feedback: AnswerFeedback,
    val words: TrueFalseWords,
)

/**
 * The right answer after a miss. A board checked pair by pair lays out its own pairs, so it has none; an order or a set of
 * pairs is a list, which Explain shows whole ([RightAnswer.listed]) while the bar keeps its one line for an option, a
 * number or a word.
 */
private data class RightAnswer(
    val answer: Answer?,
    val listed: Boolean,
)

private fun CheckedQuestion.rightAnswer(): RightAnswer {
    val answer = feedback.correctAnswer.takeUnless { feedback.isCorrect || question.key != null }
    return RightAnswer(answer, answer is Answer.Order || answer is Answer.Matches)
}

val Question.isBankQuestion: Boolean get() = capsuleKey != "wordMeanings"

private fun CheckedQuestion.hasMatchMisses(): Boolean = (answer as? Answer.Matches)?.misses?.isNotEmpty() == true && question.key != null

/** Worked steps are for a miss: a right answer already took them. */
private val CheckedQuestion.workedSteps: List<String> get() = if (feedback.isCorrect) emptyList() else feedback.workedSteps

@Composable
fun CheckedQuestion.verdict(): Verdict = verdict(feedback.isCorrect, blank = feedback.blank, notSure = answer == Answer.DontKnow)

/** Main's `useQuestionExplains`: whether Explain has anything the bar doesn't already say. [notes] is what the screen adds to it. */
@Composable
fun questionExplains(
    checked: CheckedQuestion?,
    notes: Boolean = false,
): Boolean {
    if (checked == null || !checked.question.isBankQuestion) return false
    val more = verdictReason(checked.feedback.explanation, currentLocale().toLanguageTag()).more
    return more || checked.rightAnswer().listed || checked.hasMatchMisses() || checked.workedSteps.isNotEmpty() ||
        checked.question.citation != null || notes
}

/**
 * A checked question's verdict for the bottom bar's band (main's `QuestionVerdict`): the small label with the count, streak
 * or notebook's mark, the right answer on a miss as its heaviest line, one reason, and the row that opens
 * everything else ([onExplain]), which takes focus back when Explain closes ([explainFocus]).
 */
@Composable
fun QuestionVerdict(
    checked: CheckedQuestion,
    onExplain: (() -> Unit)?,
    explainFocus: FocusRequester? = null,
) {
    val verdict = checked.verdict()
    val right = checked.rightAnswer()
    val line = if (right.listed) null else answerText(right.answer, checked.question, checked.words, checked.feedback.formattedAnswer)
    val reason = verdictReason(checked.feedback.explanation, currentLocale().toLanguageTag()).reason

    VerdictBar(verdict.tone) {
        VerdictHeader(word = verdict.label) { QuestionVerdictEnd(checked) }
        line?.let { VerdictAnswer(it) }
        reason?.let { VerdictReason(it, inExplain = onExplain != null) }
        onExplain?.let { VerdictExplainRow(it, if (explainFocus == null) Modifier else Modifier.focusRequester(explainFocus)) }
    }
}

@Composable
private fun QuestionVerdictEnd(checked: CheckedQuestion) {
    val feedback = checked.feedback
    val answer = checked.answer as? Answer.Matches
    val corrected =
        checked.question.key
            ?.size
            ?.takeIf { it > 1 && checked.question.isBankQuestion && feedback.isCorrect && answer?.misses?.size == 1 }
    corrected?.let { VerdictCount(it - 1, it) }
    val streak = feedback.hyperdrive?.streak ?: 0
    when {
        feedback.fixedCount > 0 -> VerdictSaveMark(VerdictSave.Fixed)
        feedback.savedToNotebook -> VerdictSaveMark(VerdictSave.Saved)
        corrected == null && feedback.isCorrect && streak >= SHOWN_STREAK -> VerdictStreak(streak)
    }
}

/**
 * Everything a question's verdict leaves out of the bar, for Explain (main's `QuestionExplain`): a listed answer, the pairs
 * first confused, the whole explanation, the worked steps, the source, and what the screen adds ([notes]).
 */
@Composable
fun QuestionExplain(
    checked: CheckedQuestion,
    notes: @Composable () -> Unit = {},
) {
    val reading = MaterialTheme.typography.bodyLarge
    val right = checked.rightAnswer()

    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        if (right.listed) ListedAnswer(right.answer, checked.question, checked.words, reading)
        MatchFirstTries(checked.question, checked.answer)
        checked.feedback.explanation?.let { ItemText(it, style = reading) }
        WorkedSteps(checked.workedSteps)
        checked.question.citation?.let { ItemCitationNote(it) }
        notes()
    }
}

/** What a notebook answer did, for Explain: the mistakes it fixed, or the later day it waits for. */
@Composable
fun MistakeNote(feedback: AnswerFeedback) {
    val text =
        when {
            feedback.fixedCount > 1 -> pluralStringResource(R.plurals.story_mistakes_fixed, feedback.fixedCount, feedback.fixedCount)
            feedback.requiresLaterDay -> stringResource(R.string.mistakes_practice_later_day)
            else -> return
        }
    Text(text, style = MaterialTheme.typography.bodyLarge)
}

data class Verdict(
    val label: String,
    val tone: FeedbackTone,
)

/** A blank is neither right nor wrong, and the learner's own "I don't know yet" is never "Not quite". */
@Composable
fun verdict(
    isCorrect: Boolean,
    blank: Boolean = false,
    notSure: Boolean = false,
): Verdict =
    when {
        isCorrect -> Verdict(stringResource(R.string.questions_correct), FeedbackTone.Right)
        blank -> Verdict(stringResource(R.string.questions_left_blank), FeedbackTone.Neutral)
        notSure -> Verdict(stringResource(R.string.player_verdict_sample_answer), FeedbackTone.Neutral)
        else -> Verdict(stringResource(R.string.questions_not_quite), FeedbackTone.Wrong)
    }

@Composable
private fun ListedAnswer(
    answer: Answer?,
    question: Question,
    words: TrueFalseWords,
    style: TextStyle,
) {
    val text = answerText(answer, question, words) ?: return
    Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            stringResource(R.string.verdict_right_answer),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.titleSmall,
        )
        if (answer is Answer.Text) Text(text, style = style) else ItemLine(text, style = style)
    }
}

@Composable
fun ReviewedAnswerPair(
    given: Answer,
    correct: Answer,
    question: Question,
    words: TrueFalseWords,
    formattedAnswer: String?,
) {
    for ((answer, right) in listOf(given to false, correct to true)) {
        val text = answerText(answer, question, words, formattedAnswer.takeIf { right }) ?: continue
        MistakeAnswer(right = right) {
            if (answer is Answer.Text) Text(text) else ItemLine(text)
        }
    }
}

/**
 * [label] around an answer, its words muted, as main's checkpoint review draws its "Right answer:" line: picked options,
 * pairs and numbers as item text with their math, and a typed answer exactly as typed, since it's
 * plain text (`__init__` keeps its underscores).
 */
@Composable
fun AnswerLine(
    @StringRes label: Int,
    answer: Answer?,
    question: Question,
    words: TrueFalseWords,
    style: TextStyle,
    formattedAnswer: String? = null,
) {
    val text = answerText(answer, question, words, formattedAnswer) ?: return
    val (before, after) = stringResource(label, ANSWER_MARK).split(ANSWER_MARK).let { it.first() to it.getOrElse(1) { "" } }
    val shown = if (answer is Answer.Text) SpokenText(AnnotatedString(text)) else itemLine(text)
    val muted = SpanStyle(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val line =
        buildAnnotatedString {
            withStyle(muted) { append(before) }
            append(shown.text)
            withStyle(muted) { append(after) }
        }
    RichTextLine(SpokenText(line, shown.spoken?.let { before + it + after }), Modifier, style)
}

private const val ANSWER_MARK = "\uE000"

/** An answer in words: an option's, steps in their order, pairs, a number with its unit. */
@Composable
internal fun answerText(
    answer: Answer?,
    question: Question,
    words: TrueFalseWords,
    formattedAnswer: String? = null,
): String? {
    val options = question.options.orEmpty()
    val locale = question.entry.numberLocale(currentLocale())

    return when (answer) {
        null, Answer.DontKnow -> {
            null
        }

        is Answer.Choice -> {
            options.getOrNull(answer.index)
        }

        is Answer.Choices -> {
            answer.indexes.joinToString("; ") { options.getOrElse(it) { "" } }
        }

        is Answer.Order -> {
            answer.order.joinToString(" → ") { options.getOrElse(it) { "" } }
        }

        is Answer.Text -> {
            answer.text
        }

        is Answer.TrueFalse -> {
            trueFalseLabel(answer.isTrue, words)
        }

        is Answer.Numeric -> {
            formattedAnswer ?: formatMathAnswer(answer.value, locale, question.unit?.symbol)
        }

        is Answer.Matches -> {
            val right = question.right.orEmpty()
            question.left
                .orEmpty()
                .mapIndexed { index, entry ->
                    "$entry → ${right.getOrElse(answer.matches.getOrElse(index) { -1 }) { "" }}"
                }.joinToString("; ")
        }
    }
}

/** How to solve a missed problem, step by step, with its result marked. */
@Composable
fun WorkedSteps(
    steps: List<String>,
    modifier: Modifier = Modifier,
) {
    if (steps.isEmpty()) return
    val lines =
        steps.mapIndexed { index, step ->
            val line = itemLine(step)
            DiffLine(if (index == steps.lastIndex) DiffKind.Result else DiffKind.Context, line.text, spoken = line.spoken)
        }

    // A formula reads left to right in every language.
    ProvideLayoutDirection(LayoutDirection.Ltr) {
        DiffLines(lines, added = stringResource(R.string.questions_result), modifier = modifier)
    }
}

/** A learning match's board ends with every pair right, so its result says which pairs the learner first confused. */
@Composable
private fun MatchFirstTries(
    question: Question,
    answer: Answer,
) {
    val misses = (answer as? Answer.Matches)?.misses.takeIf { question.key != null } ?: return
    val left = question.left.orEmpty()
    val right = question.right.orEmpty()
    MatchMisses(misses) { side, index ->
        itemLine((if (side == MatchSide.Left) left else right).getOrElse(index) { "" })
    }
}

private const val SHOWN_STREAK = 3
