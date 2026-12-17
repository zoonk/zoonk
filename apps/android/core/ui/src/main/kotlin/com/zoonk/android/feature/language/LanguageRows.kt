package com.zoonk.android.feature.language

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.theme.zoonk

@Composable
fun PatternRow(
    typos: Boolean,
    title: String,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(stringResource(if (typos) R.string.language_pattern_typos else R.string.language_pattern_noticed)) },
        modifier = modifier,
        onClick = onOpen,
        supporting = listRowDescription(if (typos) stringResource(R.string.language_pattern_typos_description) else title),
        leading = {
            Icon(
                painterResource(if (typos) R.drawable.ic_keyboard else R.drawable.ic_auto_awesome),
                contentDescription = null,
                modifier = Modifier.size(LANGUAGE_ROW_ICON),
                tint = if (typos) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.zoonk.warning,
            )
        },
    )
}

/** Main's `ListRowIcon`: a row's symbol at 16dp. */
val LANGUAGE_ROW_ICON = 16.dp
