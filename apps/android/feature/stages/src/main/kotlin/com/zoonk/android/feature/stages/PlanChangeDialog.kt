package com.zoonk.android.feature.stages

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.TextButton

/**
 * Main's `PlanChangeDialog`: a change that rebuilds the plan asks first, its action filled as the one strongest button,
 * as Today's sheet asks the same question.
 */
@Composable
internal fun PlanChangeDialog(
    title: String,
    confirmLabel: String,
    pending: Boolean,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
    text: @Composable () -> Unit,
) {
    AlertDialog(
        onDismissRequest = { if (!pending) onCancel() },
        title = { Text(title) },
        text = text,
        confirmButton = {
            Button(busy = pending, enabled = !pending, onClick = onConfirm) { Text(confirmLabel) }
        },
        dismissButton = {
            TextButton(onClick = onCancel, enabled = !pending) { Text(stringResource(R.string.plan_cancel)) }
        },
    )
}
