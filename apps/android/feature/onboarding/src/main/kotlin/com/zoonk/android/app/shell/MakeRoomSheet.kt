package com.zoonk.android.app.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.planlink.AtLimitBar
import com.zoonk.android.feature.subscription.SubscribeButton
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GoalMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.goalSpokenName
import com.zoonk.android.ui.components.iconButtonEdge
import com.zoonk.android.ui.components.rememberExpandedBottomSheetState
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.CloseButton
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.LearnerSummaryGoal
import java.util.UUID

internal class HeldGoals(
    val active: List<LearnerSummaryGoal>,
    val used: Long,
    val limit: Long,
) {
    val pausesNeeded get() = used - limit + 1
    val onePauseMakesRoom get() = pausesNeeded == 1L && active.size.toLong() == used

    @Composable
    fun count(): String {
        val locale = currentLocale()
        return stringResource(R.string.planlink_goals_held, formatNumber(used.toDouble(), locale), formatNumber(limit.toDouble(), locale))
    }
}

internal fun AllowanceResponse.heldGoals(goals: List<LearnerSummaryGoal>): HeldGoals? {
    val limit = activeGoals.limit ?: return null
    if (tier == AllowanceResponse.Tier.GUEST || activeGoals.used < limit) return null
    val active = goals.filter { it.kind != LearnerSummaryGoal.Kind.EXPLAIN && it.status == LearnerSummaryGoal.Status.ACTIVE }
    return HeldGoals(active, activeGoals.used, limit)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun MakeRoomSheet(
    onDismiss: () -> Unit,
    content: @Composable () -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberExpandedBottomSheetState()) {
        content()
    }
}

@Composable
internal fun MakeRoomContent(
    waitingName: String,
    held: HeldGoals,
    pausing: UUID?,
    failed: Boolean,
    onPause: (UUID) -> Unit,
    onOpenPlan: (() -> Unit)?,
    onSubscribe: () -> Unit,
    onDismiss: () -> Unit,
) {
    val title = stringResource(R.string.goal_switcher_make_room_title, waitingName)

    Column(
        Modifier
            .verticalScroll(rememberScrollState())
            .navigationBarsPadding()
            .padding(bottom = 16.dp)
            .semantics { paneTitle = title },
    ) {
        Column(Modifier.padding(horizontal = LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                WholeWordsText(title, MaterialTheme.zoonkType.sheetTitle, Modifier.weight(1f).semantics { heading() })
                CloseButton(onDismiss, Modifier.iconButtonEdge(ButtonEdge.End).offset(x = CLOSE_INK), stringResource(R.string.close_sheet))
            }
            if (held.onePauseMakesRoom) {
                Text(
                    stringResource(R.string.goal_switcher_make_room_description),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            } else {
                val count = formatNumber(held.pausesNeeded.toDouble(), currentLocale())
                SectionHeader(stringResource(R.string.goal_switcher_your_goals), detail = held.count())
                SectionHeader(stringResource(R.string.plan_pause_goal), detail = "× $count")
            }
        }

        if (!held.onePauseMakesRoom && onOpenPlan != null) {
            Column(Modifier.padding(horizontal = LIST_ITEM_INSET).padding(top = 16.dp)) {
                AtLimitBar(onSubscribe, onOpenPlan, action = stringResource(R.string.onboarding_go_to_plan))
            }
            return@Column
        }

        Column(Modifier.padding(vertical = 8.dp)) {
            held.active.forEachIndexed { index, goal ->
                if (index > 0) ListDivider()
                ActiveGoalRow(goal, busy = pausing == goal.id, enabled = pausing == null, onPause = { onPause(goal.id) })
            }
        }

        Column(Modifier.padding(horizontal = LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (failed) {
                Text(
                    stringResource(R.string.goal_switcher_start_failed),
                    Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            Text(
                stringResource(R.string.goal_switcher_make_room_subscribe),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            SubscribeButton(onSubscribe, Modifier.fillMaxWidth(), ButtonSize.Large)
        }
    }
}

@Composable
private fun ActiveGoalRow(
    goal: LearnerSummaryGoal,
    busy: Boolean,
    enabled: Boolean,
    onPause: () -> Unit,
) {
    val spoken = goalSpokenName(goal.displayName, goal.targetLanguage, goal.targetRegion)
    val pauseGoal = stringResource(R.string.goal_switcher_pause_goal, spoken)

    ListRow(
        headline = { Text(goal.displayName, Modifier.semantics { contentDescription = spoken }) },
        leading = { GoalMark(goal.displayName, goal.languageFlag) },
        trailing = {
            OutlinedButton(
                onClick = onPause,
                modifier = Modifier.semantics { contentDescription = pauseGoal },
                enabled = enabled,
                busy = busy,
                leadingIcon = { ButtonIcon(R.drawable.ic_pause) },
                size = ButtonSize.Small,
            ) {
                Text(stringResource(R.string.goal_switcher_pause))
            }
        },
    )
}

/** `ic_close` leaves 5dp blank after its ink, so the ✕ ends on the column's edge. */
private val CLOSE_INK = 5.dp
