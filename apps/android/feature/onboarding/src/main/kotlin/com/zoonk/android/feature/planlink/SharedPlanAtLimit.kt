package com.zoonk.android.feature.planlink

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.app.shell.HeldGoals
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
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
