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
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.CheckList
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SelectRow
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMainAction
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.format.factsLine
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
        Button(busy = saving, onClick = onClick, enabled = canSave, size = ButtonSize.Large) { Text(stringResource(R.string.plan_save)) }
    },
) {
    var draft by rememberSaveable(choice.group, choice.options, choice.subjects) { mutableStateOf(choice.subjects) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ExamOptionChecks(choice, draft, onChange = { draft = it }, readOnly = !enabled || saving)
        save({ onSave(draft) }, enabled && choice.canSave(draft))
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

/** Main's `useExamChoiceQuestion`: the question an exam choice asks, on the Plan and on Today alike. */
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

@Composable
fun ExamChoiceDescription(choice: ExamChoice) {
    UnavailableChoice(choice)
    if (choice.take == 1L && !choice.unavailable.isNullOrEmpty()) return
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
