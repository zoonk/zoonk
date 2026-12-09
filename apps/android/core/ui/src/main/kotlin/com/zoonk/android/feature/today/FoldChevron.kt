package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/** The fold arrow in a fold row's mark column, turned up while what it folds is open. */
@Composable
fun FoldChevron(open: Boolean) {
    Icon(
        painter = painterResource(R.drawable.ic_expand_more),
        contentDescription = null,
        modifier = Modifier.size(18.dp).rotate(if (open) 180f else 0f),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
