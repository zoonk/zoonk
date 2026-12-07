package com.zoonk.android.feature.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.layoutPart

/** How many rows follow the next one before "+N more" folds the rest, on Today and the plan's reveal. */
const val UPCOMING_ROWS = 4

/**
 * As main's `getFoldedRows`: how many of the [count] rows after the next one show while folded. A single row past the
 * first few shows: folding it would cost a tap to save one row.
 */
fun shownUpcomingRows(count: Int): Int = if (count - UPCOMING_ROWS > 1) UPCOMING_ROWS else count

/**
 * Today's fold row: the day's later rows behind one line, also used by the plan's reveal. A fold of
 * finished rows shows what it holds in the mark column (the done mark, or the skipped ring when
 * nothing in it is done) and its chevron after the words; the fold of later rows puts the chevron
 * in the mark column, as main's does.
 */
@Composable
fun FoldRow(
    label: String,
    done: Boolean,
    open: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
    skipped: Boolean = false,
) {
    val openWords = stringResource(if (open) R.string.disclosure_expanded else R.string.disclosure_collapsed)

    Box(
        modifier =
            modifier
                .layoutPart(LayoutPart.LIST, LayoutPart.Part.Row)
                .clip(MaterialTheme.shapes.medium)
                .clickable(role = Role.Button, onClick = onToggle)
                .semantics {
                    stateDescription = openWords
                    if (open) {
                        collapse { onToggle().let { true } }
                    } else {
                        expand { onToggle().let { true } }
                    }
                }.heightIn(min = 48.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        MarkedLine(
            firstLine = MaterialTheme.typography.titleSmall,
            mark = {
                when {
                    done -> DoneMark()
                    skipped -> StatusMark(MarkStatus.SkippedBlock)
                    else -> FoldChevron(open)
                }
            },
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = label,
                    modifier = Modifier.layoutPart(LayoutPart.LIST, LayoutPart.Part.Label),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.titleSmall,
                )
                if (done || skipped) FoldChevron(open)
            }
        }
    }
}

/** The fold arrow in a fold row's mark column, turned up while what it folds is open. */
@Composable
fun FoldChevron(open: Boolean) {
    Icon(
        painter = painterResource(R.drawable.ic_expand_more),
        contentDescription = null,
        modifier = Modifier.size(18.dp).rotate(if (open) 180f else 0f),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
