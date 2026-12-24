package com.zoonk.schools.family

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.LoadFailureRetry
import com.zoonk.android.R as ZoonkR

/** A part of a page that didn't come, in line with the parts that did. */
@Composable
internal fun DidNotLoad(onRetry: () -> Unit) =
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(ZoonkR.string.load_failed_title), style = MaterialTheme.typography.titleMedium)
        LoadFailureRetry(onRetry, inBar = false)
    }
