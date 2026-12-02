package com.zoonk.android.feature.mock

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.MockOptions

/**
 * A finished mock exam: its number, when (and its subject when it had one), and how it went; [onOpen] opens its result.
 * [stacked] puts how it went under the line; [chevronSpace] keeps a chevron's room on a row that can't open in a list
 * whose other rows can.
 */
@Composable
fun MockSummaryRow(
    mock: ExamMockSummary,
    onOpen: (() -> Unit)?,
    stacked: Boolean,
    modifier: Modifier = Modifier,
    points: Boolean = mock.hasPartMarks,
    chevronSpace: Boolean = false,
) {
    val subject = mockSubject(mock.shape)
    val date = mockDate(mock.finishedAt)

    MockListRow(
        headline = { Text(mockTitle(mock.number)) },
        supporting = if (subject.isEmpty()) date else stringResource(R.string.mock_row_detail, date, subject),
        trailing = mockMeasure(mock, points),
        leading = { StatusMark(MarkStatus.Done) },
        onClick = onOpen,
        modifier = modifier,
        stacked = stacked,
        chevronSpace = chevronSpace,
    )
}

/**
 * Main's list row for mocks in the page's column (the shared `ListRow`, reaching past the column's
 * margin): a mark, a title over a line, and a short fact at the end, or under the line when
 * [stacked]. [current] is the row the learner is on, on its fill, and TalkBack says so.
 */
@Composable
fun MockListRow(
    headline: @Composable () -> Unit,
    supporting: String,
    trailing: String?,
    leading: @Composable () -> Unit,
    onClick: (() -> Unit)?,
    stacked: Boolean,
    modifier: Modifier = Modifier,
    current: Boolean = false,
    chevronSpace: Boolean = false,
) {
    ListRow(
        headline = headline,
        modifier = modifier.bleed(LIST_ITEM_INSET),
        onClick = onClick,
        highlighted = current,
        stateDescription = if (current) stringResource(R.string.exam_current) else null,
        leading = leading,
        supporting = {
            Text(supporting)
            // Under the line, the fact is the row's quietest words.
            if (trailing != null && stacked) Text(trailing, style = factStyle())
        },
        meta = if (trailing != null && !stacked) ({ Text(trailing) }) else null,
        chevronSpace = chevronSpace,
    )
}

@Composable
private fun factStyle() = MaterialTheme.zoonkType.data

/**
 * Where a mock taken any time starts or continues; null when the goal offers none. [runningId] is a mock the plan
 * started, which the exam page lists and the chooser's [options] don't.
 */
fun mockEntryRoute(
    options: MockOptions,
    runningId: String? = null,
): AppRoute? =
    (runningId ?: options.running?.id?.toString())?.let { AppRoute.Mock(it) }
        ?: AppRoute.MockChooser.takeIf { options.options.isNotEmpty() }

/** The page's main action: take a mock exam, an [extra] one when the plan already has one coming, or go back to the one running. */
@Composable
fun MockEntryButton(
    options: MockOptions,
    onOpen: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    extra: Boolean = false,
    runningId: String? = null,
) {
    val route = mockEntryRoute(options, runningId) ?: return
    val label =
        when {
            route is AppRoute.Mock -> R.string.mock_continue
            extra -> R.string.mock_take_extra
            else -> R.string.mock_take_exam
        }

    Button(onClick = { onOpen(route) }, modifier = modifier) {
        Text(stringResource(label))
    }
}
