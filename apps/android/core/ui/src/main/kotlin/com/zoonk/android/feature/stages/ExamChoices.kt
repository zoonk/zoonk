package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.CheckList
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.format.factsLine
import com.zoonk.api.models.ExamChoice

/**
 * Main's `ExamChoicePicks`: the options of a choice whose candidates take several, saved together so
 * the plan isn't rebuilt on every tick. [saving] is this Save's own request; [enabled] off waits for
 * another control's. Learn draws [save] as its suggestions' main answer.
 */
@Composable
fun ExamChoicePicks(
    choice: ExamChoice,
    saving: Boolean,
    onSave: (subjects: List<String>) -> Unit,
    enabled: Boolean = true,
    picks: MutableState<List<String>> = rememberExamChoicePicks(choice),
    save: @Composable (onClick: () -> Unit, enabled: Boolean) -> Unit = { onClick, canSave ->
        Button(busy = saving, onClick = onClick, enabled = canSave, size = ButtonSize.Large) { Text(stringResource(R.string.plan_save)) }
    },
) {
    var draft by picks

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ExamOptionChecks(choice, draft, onChange = { draft = it }, readOnly = !enabled || saving)
        save({ onSave(draft) }, enabled && choice.canSave(draft))
    }
}

/** The options ticked and not saved yet, kept above the panes where unfolding moves [choice] to another one. */
@Composable
fun rememberExamChoicePicks(choice: ExamChoice?): MutableState<List<String>> =
    // By its question: a restored value is read before its inputs are compared, so another question's would fill this one.
    key(choice?.group) {
        rememberSaveable(choice?.options, choice?.subjects) { mutableStateOf(choice?.subjects.orEmpty()) }
    }

/**
 * Main's `toggleExamOption`: [picked] after a tap on [option], in the notice's order. An option taken only in a fixed
 * pick ticks or unticks that whole pick in place of the rest; one that combines joins the others that combine, up to
 * `take`, and is null once they're full.
 */
fun ExamChoice.toggled(
    picked: List<String>,
    option: String,
): List<String>? {
    val fixedPickOf = { name: String -> options.find { it.name == name }?.fixedPick }
    val fixed = fixedPickOf(option)
    if (fixed != null) return if (picked.containsAll(fixed)) emptyList() else fixed
    val combined = picked.filter { fixedPickOf(it) == null }
    return when {
        option in combined -> combined - option
        combined.size >= take -> null
        else -> options.map { it.name }.filter { it in combined || it == option }
    }
}

internal fun ExamChoice.canSave(draft: List<String>) = draft.isNotEmpty() && draft.toSet() != subjects.toSet()

/** Main's `useExamChoiceQuestion`: the question an exam choice asks, on the Plan and on Learn alike. */
@Composable
fun examChoiceQuestion(choice: ExamChoice): String =
    stringResource(
        when {
            choice.unavailable == listOf(choice.group) -> R.string.plan_exam_replace_subject
            choice.take > 1 -> R.string.plan_exam_choice_question_several
            else -> R.string.plan_exam_choice_question
        },
        choice.group,
    )

/** Main's `takesAny`: candidates may take every option, so a pick has no limit worth saying. */
fun ExamChoice.takesAny(): Boolean = take > 1 && take >= options.size

/** Main's `ExamPickLimit`: how many options a choice takes, where nothing above the picks says it already; nothing when any number may be taken. */
@Composable
fun ExamPickLimit(choice: ExamChoice) {
    if (choice.takesAny()) return
    Text(
        text = stringResource(R.string.exam_choice_pick_up_to, choice.take),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
fun ExamChoiceDescription(choice: ExamChoice) {
    UnavailableChoice(choice)
    if (choice.take == 1L && !choice.unavailable.isNullOrEmpty()) return
    SuggestionDescription(
        if (choice.takesAny()) {
            stringResource(R.string.exam_choice_left_out_any)
        } else if (choice.take > 1) {
            stringResource(R.string.exam_choice_left_out_several, choice.take)
        } else {
            stringResource(R.string.exam_choice_left_out)
        },
    )
}

@Composable
fun ExamChoiceButtons(
    choice: ExamChoice,
    enabled: Boolean,
    onChoose: (subjects: List<String>) -> Unit,
) {
    Column(Modifier.padding(top = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        choice.options.forEach { option ->
            SuggestionAction(
                onClick = { onChoose(listOf(option.name)) },
                modifier = Modifier.fillMaxWidth(),
                enabled = enabled,
                secondary = true,
            ) { Text(option.shortName ?: option.name) }
        }
    }
}

/**
 * Main's `ExamOptionChecks`: one check row per pick a tap makes, up to `take` that combine or one fixed pick whole,
 * which a tap swaps for the rest. Options taken only together share a row ("A + B"), and an option that fills every
 * place alone says so.
 */
@Composable
fun ExamOptionChecks(
    choice: ExamChoice,
    value: List<String>,
    onChange: (List<String>) -> Unit,
    readOnly: Boolean,
) {
    val fillsAll =
        if (choice.take == 2L) {
            stringResource(R.string.exam_choice_counts_as_both)
        } else {
            stringResource(R.string.exam_choice_counts_as_all, choice.take)
        }
    val labelOf = { name: String -> choice.options.find { it.name == name }?.let { it.shortName ?: it.name } ?: name }

    CheckList(
        choices =
            choice.options.mapNotNull { option ->
                val pick = option.fixedPick
                when {
                    pick != null && pick.size > 1 -> {
                        Choice(option.name, pick.joinToString(" + ") { labelOf(it) }).takeIf { pick.first() == option.name }
                    }

                    else -> {
                        val label = labelOf(option.name)
                        Choice(option.name, if (pick == null) label else factsLine(label, fillsAll))
                    }
                }
            },
        value = value,
        label = choice.group,
        onToggle = { name -> choice.toggled(value, name)?.let(onChange) },
        readOnly = readOnly,
        canPick = { choice.toggled(value, it) != null },
    )
}

@Composable
fun UnavailableChoice(choice: ExamChoice) {
    choice.unavailable?.takeIf { it.isNotEmpty() && it != listOf(choice.group) }?.let { names ->
        Text(
            text =
                buildAnnotatedString {
                    withStyle(SpanStyle(textDecoration = TextDecoration.LineThrough)) { append(joinList(names)) }
                    append(" · ")
                    append(stringResource(R.string.savedlessons_no_longer_available))
                },
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
