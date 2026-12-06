package com.zoonk.android.feature.plan

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.controlInk
import com.zoonk.android.ui.components.pickedBorder
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.disabledEmphasis
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.FocusTestSummary
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanAreasInner
import com.zoonk.api.models.PlanChangeResult
import kotlinx.datetime.toJavaLocalDate
import java.util.UUID

/** An area the learner can put depth on, with the options the exam counts inside it. */
internal data class FocusChoice(
    val area: PlanAreasInner,
    val parts: List<String>,
)

/** Main's `listFocusChoices`: a skipped area isn't offered, and an option counted inside another area goes with it. */
internal fun focusChoices(areas: List<PlanAreasInner>): List<FocusChoice> {
    val kept = areas.filterNot { it.skipped }
    return kept.filter { it.partOf == null }.map { area -> FocusChoice(area, kept.filter { it.partOf == area.name }.map { it.name }) }
}

fun canChooseFocus(plan: Plan): Boolean = planCoverage(plan) != null && focusChoices(plan.areas).size > 1

/** Main's `ChooseFocusHost` sheet: an exam's Focus test first, or the subjects picked by hand; none picked removes the focus. */
@Composable
internal fun ChooseFocusSheet(
    page: PlanPageState,
    edits: PlanEdits,
    onFocusTest: () -> Unit,
    onDismiss: () -> Unit,
) {
    PlanSheet(onDismiss) { ChooseFocusBody(page, edits, onFocusTest, onDone = onDismiss) }
}

@Composable
internal fun ColumnScope.ChooseFocusBody(
    page: PlanPageState,
    edits: PlanEdits,
    onFocusTest: () -> Unit,
    onDone: () -> Unit,
) {
    val title = stringResource(R.string.plan_where_to_focus)
    val description = stringResource(R.string.plan_where_to_focus_description)
    var saved by rememberSaveable { mutableStateOf<UUID?>(null) }
    val save = saved
    val applied = save?.let(edits::sheetApplied)

    if (save != null && edits.sheetKept(save)) {
        LaunchedEffect(save) { onDone() }
        return
    }
    if (applied != null) {
        PlanChangeApplied(
            page,
            title,
            description,
            applied,
            R.drawable.ic_my_location,
            onUndo = { edits.undo(applied.change) },
            onDone = onDone,
        )
        return
    }

    val areas = focusChoices(page.plan.areas)
    val current = areas.filter { it.area.focused }.map { it.area.name }
    var chosen by rememberSaveable { mutableStateOf(current) }
    val answer = save?.let(edits::sheetAnswer)
    val unchanged = answer?.status == PlanChangeResult.Status.UNCHANGED
    val pending = edits.isPending(PlanPart.Focus)
    val focusTest = page.plan.focusTest
    val removes = chosen.isEmpty() && current.isNotEmpty()
    val remedy = answer?.takeIf { unchanged && chosen.isNotEmpty() }?.let(::focusRemedy)

    fun save(with: PlanOp? = null) {
        val id = UUID.randomUUID()
        saved = id
        edits.change(PlanPart.Focus, listOfNotNull(PlanOp.FocusAreas(chosen), with), PlanAsker.Sheet(id))
    }

    PlanSheetContent(
        title = title,
        description = description,
        body = {
            if (unchanged) FocusUnchanged(answer, joinList(chosen))
            focusTest?.let { FocusTestLink(it, onFocusTest) }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (focusTest != null) {
                    Text(
                        text = stringResource(R.string.plan_choose_focus_yourself),
                        modifier = Modifier.semantics { heading() },
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                areas.forEach { choice ->
                    val name = choice.area.name
                    AreaChoice(
                        choice = choice,
                        checked = name in chosen,
                        enabled = !pending,
                        onCheckedChange = { checked ->
                            saved = null
                            chosen = if (checked) chosen + name else chosen - name
                        },
                    )
                }
            }
        },
        actions = {
            if (remedy != null) {
                Button(busy = pending, onClick = { save(remedy) }, modifier = Modifier.fillMaxWidth()) {
                    Text(remedyLabel(remedy))
                }
            } else {
                Button(
                    busy = pending,
                    onClick = { save() },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = chosen.toSet() != current.toSet() && !unchanged,
                ) { Text(stringResource(if (removes) R.string.plan_remove_focus else R.string.plan_save)) }
            }
            if (save != null && edits.sheetFailed(PlanPart.Focus, save)) SaveFailedText()
        },
    )
}

/** What fits more of a focus that changed nothing: the time or the date its note names, applied with it. */
private fun focusRemedy(answer: PlanChangeResult): PlanOp? {
    val minutes = answer.minutes
    val date = answer.date

    return when {
        answer.reason != PlanChangeResult.Reason.CANT_MOVE -> null
        minutes != null -> PlanOp.DailyMinutes(minutes.toInt())
        date != null -> PlanOp.TargetDate(date.toJavaLocalDate())
        else -> null
    }
}

@Composable
private fun remedyLabel(remedy: PlanOp): String =
    when (remedy) {
        is PlanOp.DailyMinutes -> {
            stringResource(R.string.plan_focus_study_time, formatMinutes(remedy.minutes, currentLocale()))
        }

        is PlanOp.TargetDate -> {
            stringResource(
                R.string.plan_focus_move_end_date,
                remedy.date?.let { formatDate(it, currentLocale(), DateStyle.Long) }.orEmpty(),
            )
        }

        else -> {
            ""
        }
    }

@Composable
private fun FocusUnchanged(
    answer: PlanChangeResult,
    areas: String,
) {
    val minutes = answer.minutes
    val date = answer.date

    Surface(color = MaterialTheme.colorScheme.surfaceContainerHighest, shape = MaterialTheme.shapes.medium) {
        Text(
            text =
                when {
                    answer.reason == PlanChangeResult.Reason.ALREADY_IN -> {
                        stringResource(R.string.plan_focus_already_in, areas)
                    }

                    minutes != null -> {
                        stringResource(R.string.plan_focus_cant_move_time, areas, formatMinutes(minutes.toInt(), currentLocale()))
                    }

                    date != null -> {
                        stringResource(
                            R.string.plan_focus_cant_move_date,
                            areas,
                            formatDate(date.toJavaLocalDate(), currentLocale(), DateStyle.Long),
                        )
                    }

                    else -> {
                        stringResource(R.string.plan_focus_cant_move, areas)
                    }
                },
            modifier = Modifier.padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun FocusTestLink(
    summary: FocusTestSummary,
    onOpen: () -> Unit,
) {
    OutlinedCard(onClick = onOpen, modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(painterResource(R.drawable.ic_my_location), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(Modifier.weight(1f)) {
                Text(
                    stringResource(R.string.focustest_title),
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.Medium,
                )
                Text(
                    focusTestLine(summary),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            com.zoonk.android.ui.components
                .ListRowChevron()
        }
    }
}

@Composable
private fun AreaChoice(
    choice: FocusChoice,
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val ink = { color: Color -> if (enabled) color else color.disabledEmphasis() }

    Surface(
        checked = checked,
        onCheckedChange = onCheckedChange,
        modifier = Modifier.fillMaxWidth().semantics { role = Role.Checkbox },
        enabled = enabled,
        shape = MaterialTheme.shapes.medium,
        color = if (checked) MaterialTheme.zoonk.selectedTint else Color.Transparent,
        border = if (checked) pickedBorder() else BorderStroke(1.dp, colors.outline),
    ) {
        Row(
            modifier = Modifier.heightIn(min = 56.dp).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    choice.area.name,
                    color = ink(colors.onSurface),
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.Medium,
                )
                if (choice.parts.isNotEmpty()) {
                    Text(
                        stringResource(R.string.plan_focus_includes, joinList(choice.parts)),
                        style = MaterialTheme.typography.bodyMedium,
                        color = ink(colors.onSurfaceVariant),
                    )
                }
                choice.area.focusPart?.takeIf { checked }?.let {
                    Text(
                        stringResource(R.string.plan_focus_only, it),
                        style = MaterialTheme.typography.bodyMedium,
                        color = ink(colors.onSurfaceVariant),
                    )
                }
            }
            Checkbox(checked = checked, onCheckedChange = null, modifier = Modifier.controlInk(), enabled = enabled)
        }
    }
}
