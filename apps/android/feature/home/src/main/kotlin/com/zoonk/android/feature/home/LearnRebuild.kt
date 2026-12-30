package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.Cover
import com.zoonk.android.feature.session.CoverAction
import com.zoonk.android.feature.session.LearnCover
import com.zoonk.android.feature.stages.PlanRebuild
import com.zoonk.android.feature.stages.StoppedRebuildAction
import com.zoonk.android.feature.stages.shown
import com.zoonk.android.feature.stages.stoppedMark
import com.zoonk.android.feature.stages.stoppedTint
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.RowPicture
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.bleed

/**
 * Main's `LearnRebuild`: new lessons the learner asked for, as one row in the offer's slot until they're in: being
 * written, or stopped with its way on (Try again, or an account for a guest). Plan says the same in the same words.
 */
@Composable
internal fun LearnRebuildRow(state: LearnNoticeState) {
    val viewModel = state.viewModel
    val rebuild =
        state.read.learn.rebuild
            ?.shown ?: return
    val title = stringResource(rebuild.title)
    val row = Modifier.bleed(LIST_ITEM_INSET).semantics { liveRegion = LiveRegionMode.Polite }
    if (!rebuild.stopped) {
        ListRow(
            headline = { Text(title) },
            modifier = row,
            supporting = { rebuild.body?.let { Text(stringResource(it)) } },
            leadingIsGlyph = false,
            leading = {
                RowPicture { CircularProgressIndicator(Modifier.size(20.dp).semantics { hideFromAccessibility() }, strokeWidth = 2.dp) }
            },
        )
        return
    }

    key(state.read.noticeVisit(), rebuild) {
        SheetRow(
            title = title,
            row = { open ->
                ListRow(
                    headline = { Text(title) },
                    modifier = row,
                    onClick = open,
                    leadingIsGlyph = false,
                    leading = {
                        RowPicture {
                            PlaceMark(
                                rebuild.stoppedMark,
                                tint = rebuild.stoppedTint(MaterialTheme.colorScheme.onSurfaceVariant),
                            )
                        }
                    },
                )
            },
        ) { close ->
            val retry = viewModel.rebuildRetry(state.read)
            val line = if (retry == RebuildRetryPhase.Failed) R.string.suggestion_save_failed else rebuild.body
            line?.let { Text(stringResource(it)) }
            StoppedRebuildAction(
                rebuild,
                retrying = retry == RebuildRetryPhase.Pending,
                onRetry = { viewModel.retryRebuild(state.read) },
                onCreateAccount = {
                    close()
                    state.navigate(AppRoute.Login)
                },
            )
        }
    }
}

@Composable
internal fun RebuildCover(
    read: LearnRead.Day,
    viewModel: LearnViewModel,
    actions: LearnActions,
) {
    val rebuild = read.learn.rebuild?.shown ?: return
    val retry = viewModel.rebuildRetry(read)
    val line =
        when {
            !rebuild.stopped -> null
            retry == RebuildRetryPhase.Failed -> R.string.suggestion_save_failed
            else -> rebuild.body
        }
    val action =
        when (rebuild) {
            PlanRebuild.Preparing -> {
                null
            }

            PlanRebuild.SignUpRequired -> {
                CoverAction(stringResource(R.string.limit_create_account), { actions.navigate(AppRoute.Login) })
            }

            else -> {
                CoverAction(
                    stringResource(R.string.plan_try_again),
                    { viewModel.retryRebuild(read) },
                    retry == RebuildRetryPhase.Pending,
                )
            }
        }
    LearnCover(
        Cover(
            stringResource(rebuild.title),
            line?.let { stringResource(it) }.orEmpty(),
            LearnKind.Lesson,
            held = !rebuild.stopped,
        ),
        action,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}
