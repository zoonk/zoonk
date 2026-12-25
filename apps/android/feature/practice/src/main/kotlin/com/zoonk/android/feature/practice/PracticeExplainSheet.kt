package com.zoonk.android.feature.practice

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.VerdictExplainActions
import com.zoonk.android.ui.components.VerdictExplainSheet

/** Explain over a practice's question: closing it gives focus back to the [row] that opened it. */
@Composable
internal fun PracticeExplainSheet(
    row: FocusRequester,
    onHide: () -> Unit,
    onContinue: () -> Unit,
    ask: (@Composable () -> Unit)?,
    content: @Composable ColumnScope.() -> Unit,
) {
    val close: () -> Unit = {
        onHide()
        row.requestFocus()
    }
    VerdictExplainSheet(
        onDismiss = close,
        actions = {
            VerdictExplainActions(onBack = close, ask = ask) { width ->
                Button(
                    onClick = {
                        onHide()
                        onContinue()
                    },
                    modifier = width,
                ) { Text(stringResource(R.string.practice_continue)) }
            }
        },
        content = content,
    )
}
