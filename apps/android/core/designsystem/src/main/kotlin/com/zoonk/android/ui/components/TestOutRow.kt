package com.zoonk.android.ui.components

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

@Composable
fun TestOutRow(
    title: String,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    isUnit: Boolean = false,
) {
    var asking by rememberSaveable(title, isUnit) { mutableStateOf(false) }
    ListRow(
        headline = { Text(stringResource(if (isUnit) R.string.test_out_unit else R.string.test_out_chapter)) },
        modifier = modifier,
        onClick = { asking = true },
        leading = { MarkIcon(R.drawable.ic_fast_forward) },
    )
    if (asking) {
        AlertDialog(
            onDismissRequest = { asking = false },
            title = { Text(title) },
            text = { Text(stringResource(if (isUnit) R.string.test_out_skip_unit else R.string.test_out_skip_chapter)) },
            confirmButton = {
                Button(onClick = {
                    asking = false
                    onOpen()
                }) { Text(stringResource(R.string.testout_start)) }
            },
            dismissButton = {
                TextButton(onClick = { asking = false }) { Text(stringResource(R.string.plan_cancel)) }
            },
        )
    }
}
