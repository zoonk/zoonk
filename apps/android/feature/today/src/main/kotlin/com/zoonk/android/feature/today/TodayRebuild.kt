package com.zoonk.android.feature.today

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
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.NoticeListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.Today

/**
 * Main's `TodayRebuild`: new lessons the learner asked for, as one row in the offer's slot until they're in: being
 * written, or stopped with Try again. Plan says the same in the same words. [asked] is a switch just made here, which
 * shows as preparing until a read says how it's going; once a read saw it and it's gone, the new lessons are in.
 */
@Composable
internal fun TodayRebuildRow(
    state: TodayNoticeState,
    asked: Boolean,
    modifier: Modifier = Modifier,
) {
    val viewModel = state.viewModel
    val saved = state.read.today.rebuild
    val retry = viewModel.rebuildRetry(state.read)
    val pending = retry == RebuildRetryPhase.Pending
    var seen by remember { mutableStateOf(false) }
    if (saved != null && !seen) seen = true
    LaunchedEffect(state.read.noticeVisit(), saved, retry) { viewModel.rebuildRead(state.read) }
    val failed = saved == Today.Rebuild.FAILED && retry != RebuildRetryPhase.Started
    val preparing = !failed && (saved != null || (asked && !seen))

    if (!failed && !preparing) return

    NoticeListRow(modifier.semantics { liveRegion = LiveRegionMode.Polite }) { rowModifier ->
        ListRow(
            headline = {
                Text(stringResource(if (failed) R.string.country_rebuild_failed_title else R.string.country_rebuild_title))
            },
            modifier = rowModifier.bleed(LIST_ITEM_INSET),
            // Try again is a line of its own under the words, as Plan's notice has it: with it the row is three lines, so
            // its mark sits on the title's.
            supporting = {
                Text(
                    stringResource(
                        when {
                            failed && retry == RebuildRetryPhase.Failed -> R.string.suggestion_save_failed
                            failed -> R.string.country_rebuild_failed_body
                            else -> R.string.country_rebuild_body
                        },
                    ),
                )
                if (failed) {
                    OutlinedButton(
                        onClick = { viewModel.retryRebuild(state.read) },
                        busy = pending,
                        enabled = !pending,
                        size = ButtonSize.Small,
                        leadingIcon = { ButtonIcon(R.drawable.ic_refresh) },
                        modifier = Modifier.padding(top = 8.dp),
                    ) {
                        Text(stringResource(R.string.plan_try_again))
                    }
                }
            },
            leading = {
                if (failed) {
                    PlaceMark(R.drawable.ic_warning, tint = MaterialTheme.zoonk.warning)
                } else {
                    CircularProgressIndicator(Modifier.size(20.dp).semantics { hideFromAccessibility() }, strokeWidth = 2.dp)
                }
            },
        )
    }
}
