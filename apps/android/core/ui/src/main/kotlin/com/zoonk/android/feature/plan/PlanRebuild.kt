package com.zoonk.android.feature.plan

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.subscription.CreateAccountButton
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Today

/**
 * Main's `GoalRebuild` past "none": the goal's one rebuild, for a new country, a new audience or an onboarding answer
 * alike, as Today, Plan and the audience pick show it. A stopped one broke ([Failed]) or the learner's allowance refused it: a guest's
 * ([SignUpRequired]) starts again once they make an account, an account's ([LimitReached]) once its allowance is back.
 * Main's `useRebuildWords`: a guest's title says it all, so it has no [body].
 */
enum class PlanRebuild(
    @param:StringRes val title: Int,
    @param:StringRes val body: Int?,
) {
    Preparing(R.string.country_rebuild_title, R.string.country_rebuild_body),
    Failed(R.string.country_rebuild_failed_title, R.string.country_rebuild_failed_body),
    LimitReached(R.string.country_rebuild_failed_title, R.string.country_rebuild_limit_body),
    SignUpRequired(R.string.country_rebuild_sign_up_title, null),
    ;

    val stopped: Boolean get() = this != Preparing
}

val Today.Rebuild.shown: PlanRebuild?
    get() =
        when (this) {
            Today.Rebuild.PREPARING -> PlanRebuild.Preparing
            Today.Rebuild.FAILED -> PlanRebuild.Failed
            Today.Rebuild.LIMIT_REACHED -> PlanRebuild.LimitReached
            Today.Rebuild.SIGN_UP_REQUIRED -> PlanRebuild.SignUpRequired
            Today.Rebuild.UNKNOWN_DEFAULT_OPEN_API -> null
        }

val PathGoal.Rebuild.shown: PlanRebuild?
    get() =
        LearnerSummaryGoal.Rebuild.entries
            .firstOrNull { it.value == value }
            ?.shown

val LearnerSummaryGoal.Rebuild.shown: PlanRebuild?
    get() =
        when (this) {
            LearnerSummaryGoal.Rebuild.PREPARING -> PlanRebuild.Preparing
            LearnerSummaryGoal.Rebuild.FAILED -> PlanRebuild.Failed
            LearnerSummaryGoal.Rebuild.LIMIT_REACHED -> PlanRebuild.LimitReached
            LearnerSummaryGoal.Rebuild.SIGN_UP_REQUIRED -> PlanRebuild.SignUpRequired
            LearnerSummaryGoal.Rebuild.NONE, LearnerSummaryGoal.Rebuild.UNKNOWN_DEFAULT_OPEN_API -> null
        }

/** Main's `StoppedRebuildMark`: a broken run warns; a refusal is a limit, drawn as every limit is. */
@get:DrawableRes
val PlanRebuild.stoppedMark: Int
    get() = if (this == PlanRebuild.Failed) R.drawable.ic_warning else R.drawable.ic_lock

/** The warning's color for a broken run, [limitTint] (the place's muted ink) for a refusal. */
@Composable
fun PlanRebuild.stoppedTint(limitTint: Color = LocalContentColor.current): Color =
    if (this == PlanRebuild.Failed) MaterialTheme.zoonk.warning else limitTint

@Composable
fun StoppedRebuildMark(
    rebuild: PlanRebuild,
    modifier: Modifier = Modifier,
    limitTint: Color = LocalContentColor.current,
) {
    Icon(painterResource(rebuild.stoppedMark), contentDescription = null, modifier = modifier, tint = rebuild.stoppedTint(limitTint))
}

/**
 * Main's `StoppedRebuildAction`, a line of its own under the words: a guest's way on is an account, which starts the
 * new plan; anyone else tries again.
 */
@Composable
fun StoppedRebuildAction(
    rebuild: PlanRebuild,
    retrying: Boolean,
    onRetry: () -> Unit,
    onCreateAccount: () -> Unit,
) {
    val modifier = Modifier.padding(top = 8.dp)
    if (rebuild == PlanRebuild.SignUpRequired) {
        CreateAccountButton(onCreateAccount, modifier = modifier)
        return
    }
    OutlinedButton(
        onClick = onRetry,
        busy = retrying,
        enabled = !retrying,
        size = ButtonSize.Small,
        leadingIcon = { ButtonIcon(R.drawable.ic_refresh) },
        modifier = modifier,
    ) {
        Text(stringResource(R.string.plan_try_again))
    }
}
