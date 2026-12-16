package com.zoonk.android.feature.questions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.PickKeyOptions

/** A checked choice: the right options (none in a duel until it ends) and the learner's picks. */
data class ChoiceCheck(
    val correct: List<Int>,
    val picked: List<Int>,
)

/**
 * One pick or several (main's block `ChoiceQuestion`), by tap or by number key. The host gets the answer once it's
 * complete, null before; key it by the question so its picks start empty. Once checked, every option stays where it was,
 * the right ones and the learner's marked.
 */
@Composable
fun ChoiceQuestion(
    options: List<String>,
    select: Select?,
    check: ChoiceCheck?,
    enabled: Boolean,
    onAnswer: (Answer?) -> Unit,
    modifier: Modifier = Modifier,
) {
    var picks by rememberSaveable { mutableStateOf(emptyList<Int>()) }
    val multi = select.isMulti
    val locked = !enabled || check != null
    val shown = check?.picked ?: picks

    fun pick(index: Int) {
        if (select != null && multi) {
            picks = if (index in picks) picks - index else picks + index
            onAnswer(if (select.isComplete(picks)) Answer.Choices(picks) else null)
            return
        }

        val cleared = picks.firstOrNull() == index
        picks = if (cleared) emptyList() else listOf(index)
        onAnswer(if (cleared) null else Answer.Choice(index))
    }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (select != null && multi) PickRule(select)

        PickKeyOptions(count = options.size, enabled = !locked, onPick = ::pick) {
            ChoiceRows(
                options = options,
                picked = shown,
                enabled = !locked,
                multi = multi,
                result = { optionResult(it, check) },
                onPick = ::pick,
            )
        }
    }
}

@Composable
fun ChoiceRows(
    options: List<String>,
    picked: List<Int>,
    enabled: Boolean,
    multi: Boolean = false,
    guessed: Boolean = false,
    label: String = stringResource(R.string.player_answer_options),
    result: (Int) -> AnswerResult? = { null },
    optionModifier: (Int) -> Modifier = { Modifier },
    onPick: (Int) -> Unit,
) {
    AnswerOptionGroup(Modifier.semantics { contentDescription = label }) {
        options.forEachIndexed { index, option ->
            AnswerOption(
                marker = index + 1,
                picked = index in picked,
                result = result(index),
                modifier = optionModifier(index),
                onClick = { onPick(index) },
                enabled = enabled,
                guessed = guessed,
                role = if (multi) Role.Checkbox else Role.RadioButton,
            ) { ItemLine(option) }
        }
    }
}

/** "Choose 2 options." or "Select all that apply." above a question with several picks. */
@Composable
fun PickRule(
    select: Select,
    modifier: Modifier = Modifier,
) {
    val text =
        when (select) {
            Select.All -> stringResource(R.string.questions_pick_all)
            is Select.Count -> pluralStringResource(R.plurals.questions_pick_count, select.count, select.count)
        }

    Text(
        text = text,
        modifier = modifier,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
        fontWeight = FontWeight.Medium,
    )
}

private fun optionResult(
    index: Int,
    check: ChoiceCheck?,
): AnswerResult? =
    when {
        check == null -> null
        index in check.correct -> AnswerResult.Right
        index in check.picked -> AnswerResult.Wrong
        else -> null
    }
