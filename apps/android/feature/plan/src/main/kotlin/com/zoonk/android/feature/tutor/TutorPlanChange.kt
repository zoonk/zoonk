package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.PlanEffectDiff
import com.zoonk.android.feature.plan.PlanOp
import com.zoonk.android.feature.plan.op
import com.zoonk.android.feature.plan.planChangeOfficialDateLine
import com.zoonk.android.feature.plan.planChangeWords
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.api.models.PathPlanOperationOutput.PathPlanOperationOutputDeepenTopicValue
import com.zoonk.api.models.PlanChange
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.api.models.PathPlanChangeDecisionInput.Status as Decision

/** A change to the plan the buddy offers: the learner applies or declines it here, and may undo it once applied. */
@Composable
internal fun TutorPlanChange(
    change: PlanChange,
    deciding: Boolean,
    failed: Boolean,
    repriced: Boolean,
    live: Boolean,
    lessonId: String?,
    onDecide: (Decision) -> Unit,
    modifier: Modifier = Modifier,
) {
    val waiting = change.status == PlanChange.Status.PROPOSED
    val proposed = waiting && live
    val replaced = change.status == PlanChange.Status.REPLACED || (waiting && !live)
    val operations = change.operations.map { it.op }
    val words = planChangeWords(change, operations)
    val turns = operations.filterIsInstance<PlanOp.AddMockTurns>().flatMap { it.turns }
    val deepen = change.deepen
    val title = deepen?.topic ?: words.title

    OutlinedCard(modifier.widthIn(max = TUTOR_CARD_MAX_WIDTH).fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    title,
                    Modifier.semantics {
                        heading()
                        liveRegion = LiveRegionMode.Polite
                    },
                    color = if (replaced) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                )
                if (deepen == null) {
                    words.why.forEach { line ->
                        Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }

            if (proposed && turns.isNotEmpty()) {
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    val label = stringResource(R.string.session_block_mock_exam)
                    turns.forEachIndexed { index, turn ->
                        if (index > 0) ListDivider()
                        ListRow(
                            modifier = Modifier.semantics(mergeDescendants = true) {},
                            leading = { KindMark(LearnKind.Mock, Modifier.semantics { contentDescription = label }) },
                            headline = { Text(formatDate(turn.from.toJavaLocalDate(), currentLocale(), DateStyle.WeekdayDayShort)) },
                            meta = turn.day?.let { day -> { Text(stringResource(R.string.exam_format_day, day)) } },
                        )
                    }
                }
            }

            if (proposed || change.status == PlanChange.Status.APPLIED) {
                if (!proposed || deepen == null) {
                    PlanEffectDiff(change.effect, repriced = proposed && repriced, title = title)
                } else {
                    Column {
                        val anchor =
                            change.operations
                                .filterIsInstance<PathPlanOperationOutputDeepenTopicValue>()
                                .firstOrNull()
                                ?.value
                                ?.anchorLessonId
                        TutorDeepenRows(deepen, sameLesson = anchor != null && anchor.toString().equals(lessonId, ignoreCase = true))
                        PlanEffectDiff(change.effect, repriced = repriced, summary = false, title = title)
                    }
                }
            }
            planChangeOfficialDateLine(
                change,
            )?.let { Text(it, fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyMedium) }

            statusLine(change, live)?.let {
                Text(
                    it,
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }

            if (!waiting || live) Decisions(change, deciding, onDecide)

            if (failed) {
                Text(
                    stringResource(R.string.tutor_plan_change_failed),
                    Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun statusLine(
    change: PlanChange,
    live: Boolean,
): String? =
    when (change.status) {
        PlanChange.Status.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }

        PlanChange.Status.APPLIED -> {
            if (change.deepen != null) stringResource(R.string.plan_change_changed) else null
        }

        PlanChange.Status.DECLINED -> {
            stringResource(R.string.tutor_plan_change_declined)
        }

        PlanChange.Status.UNDONE -> {
            stringResource(R.string.plan_change_undone)
        }

        PlanChange.Status.REPLACED -> {
            stringResource(R.string.tutor_plan_change_replaced)
        }

        PlanChange.Status.PROPOSED -> {
            if (live) null else stringResource(R.string.tutor_plan_change_replaced)
        }
    }

/**
 * The one plan change a conversation still asks about: its newest change, while it's still a proposal. An older one
 * still waiting keeps its words and says a newer one came, and answering the newest never brings an older one back,
 * so a long chat never holds several "Change my plan".
 */
internal fun liveProposal(turns: List<TutorTurn>): PlanChange? =
    turns.lastOrNull { it.planChange != null }?.planChange?.takeIf { it.status == PlanChange.Status.PROPOSED }

/** A change that would replace the exam's official date asks whether to keep it instead. */
@Composable
private fun Decisions(
    change: PlanChange,
    deciding: Boolean,
    onDecide: (Decision) -> Unit,
) {
    val overridesOfficialDate = change.officialDate != null

    when {
        change.status == PlanChange.Status.PROPOSED -> {
            // "Change my plan" takes the room "Not now" leaves.
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (change.canApply) {
                    OfferButton(
                        label = stringResource(if (overridesOfficialDate) R.string.today_plan_use_my_date else R.string.plan_apply),
                        onClick = { onDecide(Decision.APPLIED) },
                        modifier = Modifier.weight(1f),
                        enabled = !deciding,
                        focusableWhenDisabled = true,
                        filled = true,
                    )
                }
                OutlinedButton(
                    onClick = { onDecide(Decision.DECLINED) },
                    enabled = !deciding,
                    focusableWhenDisabled = true,
                    size = ButtonSize.Small,
                ) {
                    ButtonLabel(
                        stringResource(
                            if (overridesOfficialDate) R.string.plan_change_keep_official_date else R.string.tutor_plan_change_not_now,
                        ),
                    )
                }
            }
        }

        change.status == PlanChange.Status.APPLIED && change.canUndo -> {
            OutlinedButton(
                busy = deciding,
                onClick = { onDecide(Decision.UNDONE) },
                leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                size = ButtonSize.Small,
            ) {
                Text(stringResource(R.string.tutor_plan_change_undo))
            }
        }
    }
}

@Composable
private fun ButtonLabel(text: String) {
    Text(text, textAlign = TextAlign.Center)
}
