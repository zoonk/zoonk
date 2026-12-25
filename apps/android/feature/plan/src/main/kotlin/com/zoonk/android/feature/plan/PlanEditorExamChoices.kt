package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectRow
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMainAction
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.api.models.ExamChoice

/** Main's `OneOptionChoice`: an exam's choice of one as a row of Adjust plan's list, which picks its option from the row. */
@Composable
internal fun ExamChoiceRow(
    choice: ExamChoice,
    edits: PlanEdits,
    modifier: Modifier = Modifier,
) {
    val shown = edits.askedExamChoice(choice.group)?.subjects ?: choice.subjects
    val picked = choice.options.firstOrNull { it.name in shown }

    SelectRow(
        icon = R.drawable.ic_signpost,
        label = choice.group,
        shown = picked?.let { it.shortName ?: it.name } ?: stringResource(R.string.plan_exam_choice_not_set),
        options = choice.options,
        optionLabel = { it.shortName ?: it.name },
        onPick = { if (it.name !in shown) edits.chooseExamOption(choice.group, listOf(it.name), null) },
        modifier = modifier,
        pending = edits.isPending(PlanPart.ExamChoices),
    )
}

/** Main's `ManyOptionsChoice`: an exam's choice of several as its own section, with its options in sight and one Save. */
@Composable
internal fun ExamChoiceSection(
    choice: ExamChoice,
    edits: PlanEdits,
    modifier: Modifier = Modifier,
) {
    val asked = edits.askedExamChoice(choice.group)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(choice.group)
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            ExamPickLimit(choice)
            ExamChoicePicks(
                choice,
                saving = asked != null,
                enabled = !edits.isPending(PlanPart.ExamChoices) || asked != null,
                onSave = { edits.chooseExamOption(choice.group, it, null) },
            )
        }
    }
}

/**
 * Main's `ExamChoiceSuggestion`, for the plan's suggestion slot: each option saves at once, or the
 * options taken together once saved. Once the [answer] shows, it says what the change did instead, with Undo.
 */
@Composable
internal fun ExamChoiceSuggestion(
    choice: ExamChoice,
    layout: SuggestionLayout,
    failed: Boolean,
    pending: Boolean,
    saving: Boolean,
    answer: SlotAnswer?,
    onChoose: (subjects: List<String>) -> Unit,
    modifier: Modifier = Modifier,
    picks: MutableState<List<String>> = rememberExamChoicePicks(choice),
) {
    val title = examChoiceQuestion(choice)

    Suggestion(
        label = title,
        summary = answer?.text ?: title,
        layout = layout,
        modifier = modifier,
        mark = SuggestionMark.Symbol(R.drawable.ic_signpost),
        answered = answer != null,
        failed = answer?.failed == true,
        lineAction = if (answer != null) ({ answer.Undo() }) else ({ SuggestionOpen(stringResource(R.string.plan_choose)) }),
        failure = stringResource(R.string.plan_undo_failed),
    ) {
        SuggestionHeader(title)
        if (answer != null) {
            answer.Result()
            return@Suggestion
        }
        ExamChoiceDescription(choice)
        if (choice.take > 1) {
            ExamChoicePicks(choice, saving, onChoose, enabled = !pending || saving, picks = picks) { save, enabled ->
                SuggestionMainAction(stringResource(R.string.plan_save), save, enabled, busy = saving)
            }
        } else {
            ExamChoiceButtons(choice, enabled = !pending, onChoose = onChoose)
        }
        if (failed) SuggestionSaveError()
    }
}
