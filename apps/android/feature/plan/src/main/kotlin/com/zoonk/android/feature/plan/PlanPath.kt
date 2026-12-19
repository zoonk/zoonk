package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.today.FoldChevron
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.theme.zoonk

/**
 * Main's `PathSection`: the plan as one run of numbered stages ending at the goal's flag. Its rows say what it is, so it has
 * no visible title.
 */
@Composable
internal fun PathSection(
    page: PlanPageState,
    links: PlanLinks,
    modifier: Modifier = Modifier,
    alphabet: (@Composable () -> Unit)? = null,
) {
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        alphabet?.invoke()
        PathStageList(
            page.plan.stages,
            links,
            Modifier.bleed(LIST_ITEM_INSET),
            finish = page.goal.displayName,
        )
    }
}

/** Main's `PendingRedoSection`: the lessons the learner asked to study again. */
@Composable
internal fun PendingRedoSection(page: PlanPageState) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.plan_lessons_to_redo))

        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            page.plan.pendingRedos.orEmpty().forEachIndexed { index, redo ->
                if (index > 0) ListDivider()
                ListRow(
                    chevronSpace = true,
                    headline = { Text(redo.lessonTitle) },
                    leading = {
                        Icon(
                            painterResource(R.drawable.ic_replay),
                            contentDescription = stringResource(R.string.tutor_deepen_redo),
                            modifier = Modifier.size(markSize()),
                            tint = MaterialTheme.colorScheme.onSurface,
                        )
                    },
                )
            }
        }
    }
}

/**
 * Main's `FoldRow` for the chapters a list leaves out: the fold arrow in the mark column, then the words. With [open]
 * it folds them away again, and TalkBack hears whether it's open.
 */
@Composable
internal fun MoreChaptersRow(
    text: String,
    open: Boolean = false,
    indent: Dp = 0.dp,
    onClick: () -> Unit,
) {
    val openWords = stringResource(if (open) R.string.disclosure_expanded else R.string.disclosure_collapsed)

    ListRow(
        modifier =
            Modifier.semantics {
                stateDescription = openWords
                if (open) collapse { onClick().let { true } } else expand { onClick().let { true } }
            },
        headline = { Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant) },
        onClick = onClick,
        indent = indent,
        chevron = false,
        leading = { FoldChevron(open) },
    )
}

internal val SHEET_MARGIN = 24.dp

@Composable
internal fun MetaLine(
    text: String,
    color: Color = MaterialTheme.colorScheme.onSurfaceVariant,
) {
    Text(text = text, style = MaterialTheme.typography.bodyMedium, color = color)
}
