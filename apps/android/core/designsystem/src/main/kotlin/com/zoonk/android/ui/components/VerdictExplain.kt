package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/**
 * Main's `VerdictExplainPanel` on a phone: Explain over the task at the window's whole height, the page after the split on a
 * spread. What the verdict left out of the bar scrolls under its title, and the bar's own buttons ([actions]) stay at its
 * foot inside the sheet's margins, where the way back closes it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VerdictExplainSheet(
    onDismiss: () -> Unit,
    actions: @Composable () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    val title = stringResource(R.string.verdict_explain)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        modifier = Modifier.semantics { paneTitle = title },
        sheetState = rememberExpandedBottomSheetState(),
    ) {
        Column(Modifier.fillMaxHeight()) {
            SectionLabel(title, Modifier.padding(horizontal = SHEET_MARGIN).padding(bottom = 16.dp))
            Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = SHEET_MARGIN)
                    .padding(bottom = SHEET_MARGIN),
                content = content,
            )
            Box(Modifier.padding(horizontal = SHEET_MARGIN).padding(bottom = 8.dp)) { TaskActionBar { actions() } }
        }
    }
}

/**
 * Main's `VerdictExplainActions`, for a task whose bar has no way back of its own: back closes Explain, then the bar's main
 * action ([main]) and the buddy's [ask] in their places.
 */
@Composable
fun VerdictExplainActions(
    onBack: () -> Unit,
    ask: (@Composable () -> Unit)?,
    main: @Composable (Modifier) -> Unit,
) {
    TaskActions(back = { StepBackButton(onClick = onBack) }, ask = ask, content = main)
}

private val SHEET_MARGIN = 24.dp
