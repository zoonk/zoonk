package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.android.R as ZoonkR

/** Shown only while something is on this phone and nowhere else. */
@Composable
fun SavedOnPhone(modifier: Modifier = Modifier) {
    Surface(
        modifier.semantics { liveRegion = LiveRegionMode.Polite },
        RoundedCornerShape(ZoonkRadius.lg),
        MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
            MarkIcon(ZoonkR.drawable.ic_cloud_off, size = 18.dp)
            Text(stringResource(R.string.school_on_phone), style = MaterialTheme.typography.labelLarge)
        }
    }
}
