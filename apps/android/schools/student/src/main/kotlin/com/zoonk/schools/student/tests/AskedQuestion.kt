package com.zoonk.schools.student.tests

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.practice.AnsweredItemSet
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.ChoiceRows
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.NumericAnswerField
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.hasSupport
import com.zoonk.android.feature.questions.picks
import com.zoonk.android.feature.questions.trueFalseLabel
import com.zoonk.android.ui.components.OutlinedTextField
import kotlinx.coroutines.flow.drop
import com.zoonk.android.R as ZoonkR

private const val MAX_TEXT = 20_000

/**
 * One question of a test. It takes an answer and says nothing of whether it's right. As in practice, a question about
 * something on the page before the fold goes right over its answers.
 */
@Composable
internal fun AskedQuestion(
    question: Question,
    answer: Answer?,
    part: StepPart,
    inlineSet: Boolean,
    speech: SpeechPlayer,
    onSay: (answer: Answer?, isTyped: Boolean) -> Unit,
    onNext: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        if (part.showsScreen) {
            question.set?.takeIf { inlineSet }?.let { AnsweredItemSet(it, speech, playsFor = question.itemId) }
            ItemSupport(question)
        }
        if (if (question.hasSupport) part.showsTurn else part.showsScreen) QuestionTitle(question.question)
        if (part.showsTurn) AnswerField(question, answer, onSay, onNext)
    }
}

@Composable
private fun AnswerField(
    question: Question,
    answer: Answer?,
    onSay: (answer: Answer?, isTyped: Boolean) -> Unit,
    onNext: () -> Unit,
) {
    val words = TrueFalseWords.TrueFalse
    val options =
        if (question.format ==
            QuestionFormat.TrueFalse
        ) {
            listOf(trueFalseLabel(true, words), trueFalseLabel(false, words))
        } else {
            question.options
        }
    when {
        !options.isNullOrEmpty() -> {
            ChoiceRows(options, picked = answer.picks, enabled = true) { onSay(Answer.Choice(it), false) }
        }

        question.format == QuestionFormat.Numeric -> {
            // What it began with: the field keeps its own text from there.
            val first = remember { (answer as? Answer.Numeric)?.value }
            NumericAnswerField(
                question.entry,
                question.unit,
                mark = null,
                enabled = true,
                onAnswer = { typed -> if (typed != answer) onSay(typed, true) },
                onSubmit = {
                    onSay(it, true)
                    onNext()
                },
                initialValue = first,
            )
        }

        else -> {
            WrittenAnswer(
                (answer as? Answer.Text)?.text.orEmpty(),
            ) { text -> onSay(text.takeIf(String::isNotBlank)?.let { Answer.Text(it) }, true) }
        }
    }
}

@Composable
private fun WrittenAnswer(
    said: String,
    onSay: (String) -> Unit,
) {
    val label = stringResource(ZoonkR.string.questions_your_answer)
    val field = rememberTextFieldState(said)
    val latest by rememberUpdatedState(onSay)
    LaunchedEffect(field) { snapshotFlow { field.text.toString() }.drop(1).collect { latest(it) } }
    OutlinedTextField(
        field,
        Modifier.fillMaxWidth().semantics { contentDescription = label },
        maxLength = MAX_TEXT,
        lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 6),
    )
}
