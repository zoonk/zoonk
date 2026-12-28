package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.android.R as ZoonkR

/** In place of a box whose words would reach nobody: what's missing, and who adds it. */
@Composable
fun NobodyToWrite(canAdd: Boolean) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        MarkIcon(ZoonkR.drawable.ic_warning, size = 18.dp, tint = MaterialTheme.zoonk.warning)
        Text(
            stringResource(if (canAdd) R.string.school_messages_add_email else R.string.school_messages_ask_email),
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}
