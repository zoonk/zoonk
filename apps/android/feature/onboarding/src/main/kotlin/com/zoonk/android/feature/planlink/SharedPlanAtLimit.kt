package com.zoonk.android.feature.planlink

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.shell.HeldGoals
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.components.flagEmoji
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.goalSpokenName
import java.util.UUID

/**
 * Main's `SharedPlanAtLimit`: a learner whose goals fill every slot sees them, and this plan as the dashed one that doesn't
 * fit. After enough pauses, the page reads the allowance again and offers the plan's own start.
 */
internal class PlanLinkRoom(
    val held: HeldGoals,
    val refreshing: Boolean = false,
    val onRetry: (() -> Unit)? = null,
    val pause: suspend (UUID) -> Boolean,
)

@Composable
internal fun GoalSlots(
    held: HeldGoals,
    title: String,
    modifier: Modifier = Modifier,
) {
    Column(modifier.widthIn(max = SLOTS_WIDTH), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        SectionHeader(stringResource(R.string.goal_switcher_your_goals))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            held.active.forEach { goal ->
                GoalSlot(
                    letter = goal.displayName,
                    flag = goal.languageFlag,
                    label = goal.displayName,
                    spoken = goalSpokenName(goal.displayName, goal.targetLanguage, goal.targetRegion),
                )
            }
            GoalSlot(letter = title, flag = null, label = stringResource(R.string.planlink_this_plan), spoken = null, dashed = true)
        }
    }
}

@Composable
private fun GoalSlot(
    letter: String,
    flag: String?,
    label: String,
    spoken: String?,
    dashed: Boolean = false,
) {
    val colors = MaterialTheme.colorScheme
    val emoji = flag?.let(::flagEmoji)
    val scale = glyphScale()
    val tile =
        if (dashed) {
            Modifier.dashedBorder(2.dp, colors.outline, RoundedCornerShape(SLOT_RADIUS))
        } else {
            Modifier.background(colors.surfaceContainerHigh, RoundedCornerShape(SLOT_RADIUS))
        }

    Column(
        Modifier.width(SLOT_WIDTH * scale),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(SLOT_SIZE * scale).then(tile).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
            if (emoji != null) {
                Text(emoji, style = MaterialTheme.typography.titleLarge)
            } else {
                LetterMark(
                    letter = letter.firstOrNull()?.uppercase().orEmpty(),
                    size = 24.dp * scale,
                    share = 0.75f,
                    color = colors.onSurface,
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Medium),
                )
            }
        }
        Text(
            label,
            modifier = spoken?.let { Modifier.semantics { contentDescription = it } } ?: Modifier,
            color = if (dashed) colors.onSurface else colors.onSurfaceVariant,
            fontWeight = if (dashed) FontWeight.Medium else null,
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** The free way to make room leads, with Subscribe beside it. */
@Composable
internal fun AtLimitBar(
    onSubscribe: () -> Unit,
    onMakeRoom: () -> Unit,
) {
    TaskActions { main ->
        OutlinedButton(onClick = onSubscribe) { Text(stringResource(R.string.subscription_subscribe)) }
        Button(onClick = onMakeRoom, modifier = main) { Text(stringResource(R.string.planlink_make_room)) }
    }
}

private val SLOT_SIZE = 56.dp
private val SLOT_WIDTH = 72.dp
private val SLOT_RADIUS = 16.dp
private val SLOTS_WIDTH = 576.dp

/** Main's `CourseStartFailureNote` under a shared plan: the Plan, where a goal can be paused, beside Subscribe. */
@Composable
internal fun LimitBar(
    limit: GoalLimitReason,
    onSubscribe: () -> Unit,
    onOpenPlan: () -> Unit,
) {
    TaskActions { main ->
        if (limit == GoalLimitReason.ActiveGoals) {
            OutlinedButton(onClick = onOpenPlan) { Text(stringResource(R.string.onboarding_go_to_plan)) }
        }
        Button(onClick = onSubscribe, modifier = main) { Text(stringResource(R.string.subscription_subscribe)) }
    }
}
