package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectRow
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMainAction
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.statusLink
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.GoalAudience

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
            ExamPickLimit(choice.take)
            ExamChoicePicks(
                choice,
                saving = asked != null,
                enabled = !edits.isPending(PlanPart.ExamChoices) || asked != null,
                onSave = { edits.chooseExamOption(choice.group, it, null) },
            )
        }
    }
}

/** Main's `PlanChoiceLines`: which options of each exam choice the plan follows, with Change; an unpicked choice is the suggestion's. */
@Composable
fun PlanChoiceLines(
    choices: List<ExamChoice>,
    onChange: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val picked = choices.filter { it.subjects.isNotEmpty() }
    if (picked.isEmpty()) return
    Column(modifier) {
        picked.forEach { choice ->
            key(choice.group) {
                val line = stringResource(R.string.plan_choice_picked, choice.group, joinList(choice.pickedNames()))
                val link = statusLink(stringResource(R.string.plan_choice_change), onChange)
                val ink = MaterialTheme.colorScheme.onSurface
                // One sentence with the change inline, as main's: "Foreign language: Inglês · Change".
                LinkText(
                    text =
                        buildAnnotatedString {
                            append(line)
                            append("\u00A0·\u00A0")
                            withStyle(SpanStyle(color = ink)) { append(link) }
                        },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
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
            ExamChoicePicks(choice, saving, onChoose, enabled = !pending || saving) { save, enabled ->
                SuggestionMainAction(stringResource(R.string.plan_save), save, enabled, busy = saving)
            }
        } else {
            ExamChoiceButtons(choice, enabled = !pending, onChoose = onChoose)
        }
        if (failed) SuggestionSaveError()
    }
}

/** Lessons written for professionals, said where the plan is first shown, with the way to change it. */
@Composable
fun PlanAudienceLine(
    audience: GoalAudience?,
    onChange: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (audience?.built?.value != "practitioner") return
    val link = statusLink(stringResource(R.string.plan_choice_change), onChange)
    val ink = MaterialTheme.colorScheme.onSurface
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(R.drawable.ic_work), contentDescription = null, tint = muted, modifier = Modifier.size(14.dp))
        LinkText(
            text =
                buildAnnotatedString {
                    append(audienceName(practitioner = true))
                    append("\u00A0·\u00A0")
                    withStyle(SpanStyle(color = ink)) { append(link) }
                },
            style = MaterialTheme.typography.bodyMedium,
            color = muted,
        )
    }
}

internal fun ExamChoice.pickedNames(): List<String> = options.filter { it.name in subjects }.map { it.shortName ?: it.name }
