package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.goalErrorMessage
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.feature.subscription.SubscribeGate
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.HeldSlot
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.comesBackLine
import com.zoonk.android.ui.components.limitLifted

/** An account asks for one, a Plus limit says what Plus lifts, anything else in words. */
@Composable
fun GoalErrorAlert(
    error: GoalError?,
    navigate: (AppRoute) -> Unit,
) {
    GoalErrorAlert(
        error,
        onCreateAccount = { navigate(AppRoute.Login) },
        onOpenPlan = { navigate(AppRoute.Plan()) },
        onSubscribe = { navigate(AppRoute.Subscription) },
    )
}

@Composable
fun GoalErrorAlert(
    error: GoalError?,
    onCreateAccount: () -> Unit,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
) {
    error ?: return
    val alert = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
    val limit = (error as? GoalError.Limit)?.reason

    when {
        limit != null && limit.isPlusLimit -> {
            GoalLimitNotice(limit, onOpenPlan = onOpenPlan, onSubscribe = onSubscribe, modifier = alert)
        }

        error.needsAccount -> {
            Column(alert, verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(goalErrorMessage(error), style = MaterialTheme.typography.bodyLarge)
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    CreateAccountButton(onCreateAccount, Modifier.fillMaxWidth())
                    LogInAction(onCreateAccount)
                }
            }
        }

        else -> {
            Text(
                goalErrorMessage(error),
                modifier = alert,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/** Main's `SignUpLinks`: a guest's two ways into an account, in the bar of a screen that needs one. */
@Composable
fun AccountActions(onAccount: () -> Unit) {
    TaskActions { main ->
        LogInAction(onAccount)
        CreateAccountButton(onAccount, main)
    }
}

@Composable
private fun CreateAccountButton(
    onClick: () -> Unit,
    modifier: Modifier,
) {
    Button(onClick = onClick, modifier = modifier) { Text(stringResource(R.string.onboarding_create_account)) }
}

/** The gate a learner meets on trying to start a goal that only subscribing makes room for. */
@Composable
@Suppress("LoudOtherAction") // The alert's own small action, as main's gate draws it.
private fun GoalLimitNotice(
    reason: GoalLimitReason,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (reason is GoalLimitReason.MonthlyGoals) {
        // Its day coming while it shows changes only its line; what's under the notice doesn't move for that.
        val lifted = limitLifted(reason.limit)
        HeldSlot(gated = !lifted, modifier) {
            // Once its day comes nothing ran out: no title says it did and nothing is offered to buy.
            if (lifted) {
                GateWords(title = null, line = comesBackLine(reason.limit))
            } else {
                SubscribeGate(
                    title = stringResource(R.string.limit_goals_used),
                    onSubscribe = onSubscribe,
                    line = comesBackLine(reason.limit),
                )
            }
        }
        return
    }
    SubscribeGate(
        title = stringResource(R.string.onboarding_goals_at_once_title),
        onSubscribe = onSubscribe,
        modifier = modifier,
        line = stringResource(R.string.onboarding_goals_at_once_line),
        action = {
            OutlinedButton(onClick = onOpenPlan, size = ButtonSize.Small) { Text(stringResource(R.string.onboarding_go_to_plan)) }
        },
    )
}
