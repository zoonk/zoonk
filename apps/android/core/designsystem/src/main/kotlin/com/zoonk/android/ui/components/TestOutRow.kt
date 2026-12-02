package com.zoonk.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

/** Main's `TestOutStartRow`: one line, the skip mark, the question, and what pressing it does at its end. */
@Composable
fun TestOutRow(
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    title: String = stringResource(R.string.test_out_title),
) {
    ListRow(
        headline = { Text(title) },
        modifier = modifier,
        onClick = onOpen,
        leading = { MarkIcon(R.drawable.ic_fast_forward) },
        meta = { Text(stringResource(R.string.test_out_take), style = MaterialTheme.typography.bodyMedium) },
    )
}
