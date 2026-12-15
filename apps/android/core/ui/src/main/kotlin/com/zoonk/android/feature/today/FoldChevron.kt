package com.zoonk.android.feature.today

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import com.zoonk.android.R
import com.zoonk.android.ui.components.MarkIcon

/** The fold arrow in a fold row's mark column, turned up while what it folds is open. */
@Composable
fun FoldChevron(open: Boolean) {
    MarkIcon(
        R.drawable.ic_expand_more,
        Modifier.rotate(if (open) 180f else 0f),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
