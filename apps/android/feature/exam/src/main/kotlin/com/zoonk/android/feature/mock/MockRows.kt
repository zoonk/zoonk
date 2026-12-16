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
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.ExamMockSummary
import com.zoonk.api.models.MockOptions

@Composable
fun MockSummaryRow(
    mock: ExamMockSummary,
    onOpen: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val subject = mockSubject(mock.shape)
    val score = mockMeasure(mock)
    val detail =
        when {
            subject.isEmpty() -> score
            score == null -> subject
            else -> stringResource(R.string.mock_row_detail, score, subject)
        }
    ListRow(
        headline = { Text(mockTitle(mock.number)) },
        modifier = modifier.bleed(LIST_ITEM_INSET),
        onClick = onOpen,
        leading = { StatusMark(MarkStatus.Done) },
        supporting = detail?.let { { Text(it, style = MaterialTheme.typography.bodySmall.withTabularFigures()) } },
        meta = { Text(mockDate(mock.finishedAt)) },
    )
}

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

/** The page's main action: take a mock exam, or go back to the one running. */
@Composable
fun MockEntryButton(
    options: MockOptions,
    onOpen: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    runningId: String? = null,
) {
    val route = mockEntryRoute(options, runningId) ?: return
    val label = if (route is AppRoute.Mock) R.string.today_continue_mock else R.string.mock_take_exam

    Button(onClick = { onOpen(route) }, modifier = modifier) {
        Text(stringResource(label))
    }
}
