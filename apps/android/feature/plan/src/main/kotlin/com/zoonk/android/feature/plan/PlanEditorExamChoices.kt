package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.CheckList
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SelectRow
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.statusLink
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.GoalAudience

/**
 * An exam's choice as a row of Adjust plan's list: a choice of one picks its option from the row; a choice of several
 * opens its own sheet, where its options are saved together.
 */
@Composable
internal fun ExamChoiceRow(
    choice: ExamChoice,
    edits: PlanEdits,
    drafts: EditorDrafts,
    modifier: Modifier = Modifier,
) {
    if (choice.take <= 1) {
        OneOptionChoice(choice, edits, modifier)
        return
    }
    val pending = edits.isPending(PlanPart.ExamChoices)
    val picked = choice.pickedNames()

    ListRow(
        headline = { Text(choice.group) },
        modifier = modifier,
        onClick = { drafts.choice = choice.group },
        busy = pending && edits.askedExamChoice(choice.group) != null,
        leading = { MarkIcon(R.drawable.ic_signpost) },
        meta = {
            Text(
                if (picked.isEmpty()) stringResource(R.string.plan_exam_choice_not_set) else joinList(picked),
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        },
    )
    if (drafts.choice == choice.group) ManyOptionsSheet(choice, edits, onDismiss = { drafts.choice = null })
}

@Composable
private fun OneOptionChoice(
    choice: ExamChoice,
    edits: PlanEdits,
    modifier: Modifier,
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

/** A choice of several in its own sheet, which closes once the picks it saved are the plan's. */
@Composable
private fun ManyOptionsSheet(
    choice: ExamChoice,
    edits: PlanEdits,
    onDismiss: () -> Unit,
) {
    val pending = edits.isPending(PlanPart.ExamChoices)
    val asked = edits.askedExamChoice(choice.group)
    val opened = remember { choice.subjects }

    LaunchedEffect(choice.subjects) { if (choice.subjects != opened) onDismiss() }

    PlanSheet(onDismiss) {
        PlanSheetContent(
            title = choice.group,
            description = stringResource(R.string.exam_choice_pick_up_to, choice.take),
            body = {
                ExamChoicePicks(
                    choice,
                    saving = asked != null,
                    enabled = !pending || asked != null,
                    onSave = { edits.chooseExamOption(choice.group, it, null) },
                    save = { onClick, canSave ->
                        Button(busy = asked != null, onClick = onClick, modifier = Modifier.fillMaxWidth(), enabled = canSave) {
                            Text(stringResource(R.string.plan_save))
                        }
                    },
                )
            },
            actions = { if (edits.hasFailed(PlanPart.ExamChoices)) SaveFailedText() },
        )
    }
}

/**
 * Main's `ExamChoicePicks`: the options of a choice whose candidates take several, saved together so
 * the plan isn't rebuilt on every tick. [saving] is this Save's own request; [enabled] off waits for
 * another control's. Today draws [save] as its suggestions' main answer.
 */
@Composable
fun ExamChoicePicks(
    choice: ExamChoice,
    saving: Boolean,
    onSave: (subjects: List<String>) -> Unit,
    enabled: Boolean = true,
    save: @Composable (onClick: () -> Unit, enabled: Boolean) -> Unit = { onClick, canSave ->
        Button(busy = saving, onClick = onClick, enabled = canSave) { Text(stringResource(R.string.plan_save)) }
    },
) {
    var draft by rememberSaveable(choice.subjects) { mutableStateOf(choice.subjects) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        CheckList(
            choices = choice.options.map { Choice(it.name, it.shortName ?: it.name) },
            value = draft,
            label = choice.group,
            onToggle = { draft = choice.toggled(draft, it) },
            max = choice.take.toInt(),
            readOnly = !enabled || saving,
        )
        save({ onSave(draft) }, enabled && choice.canSave(draft))
    }
}

/** [picked] with [option] ticked or unticked, in the notice's order. */
fun ExamChoice.toggled(
    picked: List<String>,
    option: String,
): List<String> =
    when {
        option in picked -> picked - option
        picked.size >= take -> picked
        else -> options.map { it.name }.filter { it in picked || it == option }
    }

internal fun ExamChoice.canSave(draft: List<String>) = draft.isNotEmpty() && draft.toSet() != subjects.toSet()

internal fun ExamChoice.pickedNames(): List<String> = options.filter { it.name in subjects }.map { it.shortName ?: it.name }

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
                Text(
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

/** Main's `useExamChoiceQuestion`: the question an exam choice asks, on the Plan and on Today alike. */
@Composable
fun examChoiceQuestion(choice: ExamChoice): String =
    stringResource(
        if (choice.take > 1) R.string.plan_exam_choice_question_several else R.string.plan_exam_choice_question,
        choice.group,
    )

/** Main's `ExamPickLimit`: how many options a choice takes, where nothing above the picks says it already. */
@Composable
fun ExamPickLimit(take: Long) {
    Text(
        text = stringResource(R.string.exam_choice_pick_up_to, take),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
fun ExamChoiceDescription(choice: ExamChoice) {
    SuggestionDescription(
        if (choice.take > 1) {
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
            ExamChoicePicks(choice, saving, onChoose, enabled = !pending || saving)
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
        Text(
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
