package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.chip
import com.zoonk.android.ui.theme.zoonk

/** "Asked a lot": a few words on a soft amber tint, never color alone. */
@Composable
fun FrequencyChip(modifier: Modifier = Modifier) {
    Text(
        text = stringResource(R.string.goalcontent_asked_a_lot),
        modifier =
            modifier
                .background(MaterialTheme.zoonk.warning.copy(alpha = CHIP_TINT_ALPHA), MaterialTheme.shapes.chip)
                .padding(horizontal = 6.dp, vertical = 2.dp),
        color = MaterialTheme.colorScheme.onSurface,
        style = MaterialTheme.typography.labelMedium,
        maxLines = 1,
    )
}

private const val CHIP_TINT_ALPHA = 0.15f
