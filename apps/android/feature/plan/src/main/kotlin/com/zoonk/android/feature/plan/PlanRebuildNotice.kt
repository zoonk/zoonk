package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.ui.components.NOTICE_PADDING
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.delay

/** Plan's notice: the goal's rebuild as it stands, or, once it saved while the Plan showed, that the new plan is ready. */
internal sealed interface RebuildNotice {
    data class Shown(
        val rebuild: PlanRebuild,
    ) : RebuildNotice

    data object Ready : RebuildNotice
}

/**
 * While the goal's new lessons are written (a new country, a new audience or an onboarding answer) the summary is read
 * again every so often, which is how the Plan learns they saved; it then reads the new plan and says it's ready until
 * the learner leaves.
 */
@Composable
internal fun rememberRebuildNotice(
    goal: LearnerSummaryGoal,
    app: AppContainer,
): RebuildNotice? {
    val rebuild = goal.rebuild.shown
    var waited by remember(goal.id) { mutableStateOf(false) }
    var ready by remember(goal.id) { mutableStateOf(false) }

    WhileShown(rebuild == PlanRebuild.Preparing) {
        while (true) {
            delay(PLAN_REBUILD_REFRESH)
            app.learnerSummary.summary.refresh()
        }
    }
    LaunchedEffect(rebuild) {
        when {
            rebuild == PlanRebuild.Preparing -> {
                waited = true
                ready = false
            }

            rebuild != null -> {
                waited = false
            }

            waited -> {
                waited = false
                ready = true
                app.plans.plan[goal.id].refresh()
            }
        }
    }

    return when {
        rebuild != null -> RebuildNotice.Shown(rebuild)
        ready -> RebuildNotice.Ready
        else -> null
    }
}

/** Preparing and stopped are cards above the roadmap; ready is one quiet line, as main's. */
@Composable
internal fun PlanRebuildNotice(
    rebuild: RebuildNotice,
    retrying: Boolean,
    onRetry: () -> Unit,
    onCreateAccount: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val announced = modifier.semantics { liveRegion = LiveRegionMode.Polite }
    if (rebuild !is RebuildNotice.Shown) {
        Text(
            stringResource(R.string.country_rebuild_ready),
            announced,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        return
    }
    val shown = rebuild.rebuild
    OutlinedCard(announced.fillMaxWidth()) {
        Row(Modifier.padding(NOTICE_PADDING), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (shown.stopped) {
                StoppedRebuildMark(shown, limitTint = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                CircularProgressIndicator(Modifier.size(20.dp).semantics { hideFromAccessibility() }, strokeWidth = 2.dp)
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(shown.title), style = MaterialTheme.typography.titleSmall)
                shown.body?.let { body ->
                    Text(
                        stringResource(body),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                if (shown.stopped) StoppedRebuildAction(shown, retrying, onRetry, onCreateAccount)
            }
        }
    }
}
