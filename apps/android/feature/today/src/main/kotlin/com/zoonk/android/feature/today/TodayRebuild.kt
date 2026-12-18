package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.StoppedRebuildAction
import com.zoonk.android.feature.plan.shown
import com.zoonk.android.feature.plan.stoppedMark
import com.zoonk.android.feature.plan.stoppedTint
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.NoticeListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.bleed

/**
 * Main's `TodayRebuild`: new lessons the learner asked for, as one row in the offer's slot until they're in: being
 * written, or stopped with its way on (Try again, or an account for a guest). Plan says the same in the same words.
 */
@Composable
internal fun TodayRebuildRow(
    state: TodayNoticeState,
    modifier: Modifier = Modifier,
) {
    val viewModel = state.viewModel
    val rebuild =
        state.read.today.rebuild
            ?.shown ?: return
    val retry = viewModel.rebuildRetry(state.read)

    NoticeListRow(modifier.semantics { liveRegion = LiveRegionMode.Polite }) { rowModifier ->
        ListRow(
            headline = { Text(stringResource(rebuild.title)) },
            modifier = rowModifier.bleed(LIST_ITEM_INSET),
            // The way on is a line of its own under the words, as Plan's notice has it: with it the row is three lines,
            // so its mark sits on the title's.
            supporting = {
                Text(
                    stringResource(
                        if (rebuild.stopped &&
                            retry == RebuildRetryPhase.Failed
                        ) {
                            R.string.suggestion_save_failed
                        } else {
                            rebuild.body
                        },
                    ),
                )
                if (rebuild.stopped) {
                    StoppedRebuildAction(
                        rebuild,
                        retrying = retry == RebuildRetryPhase.Pending,
                        onRetry = { viewModel.retryRebuild(state.read) },
                        onCreateAccount = { state.navigate(AppRoute.Login) },
                    )
                }
            },
            leading = {
                if (rebuild.stopped) {
                    PlaceMark(rebuild.stoppedMark, tint = rebuild.stoppedTint(MaterialTheme.colorScheme.onSurfaceVariant))
                } else {
                    CircularProgressIndicator(Modifier.size(20.dp).semantics { hideFromAccessibility() }, strokeWidth = 2.dp)
                }
            },
        )
    }
}
