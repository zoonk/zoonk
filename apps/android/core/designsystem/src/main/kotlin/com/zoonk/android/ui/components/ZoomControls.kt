package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent

@Composable
fun ZoomControls(
    scale: Float,
    onZoomOut: () -> Unit,
    onFit: () -> Unit,
    onZoomIn: () -> Unit,
    modifier: Modifier = Modifier,
    maxScale: Float = PanZoom.MAX_SCALE,
    canFit: Boolean = scale > 1f,
) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val compact = maxWidth < 160.dp
        val padding = if (compact) PaddingValues(vertical = 8.dp) else ButtonDefaults.ButtonWithIconContentPadding
        val lineHeight =
            with(LocalDensity.current) {
                MaterialTheme.typography.labelLarge.lineHeight
                    .toDp()
            }
        val contentHeight = maxOf(lineHeight, if (compact) 0.dp else ButtonDefaults.IconSize)
        val height = maxOf(ButtonDefaults.MinHeight, contentHeight + padding.calculateTopPadding() + padding.calculateBottomPadding())
        FlowRow(
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedIconButton(modifier = Modifier.size(height), onClick = onZoomOut, enabled = scale > 1f) {
                Icon(painterResource(R.drawable.ic_remove), contentDescription = stringResource(R.string.mindmaps_zoom_out))
            }
            val fit = stringResource(R.string.mindmaps_fit)
            OutlinedButton(
                onClick = onFit,
                enabled = canFit,
                modifier = Modifier.height(height).semantics { contentDescription = fit },
                contentPadding = padding,
            ) {
                if (!compact) {
                    Icon(painterResource(R.drawable.ic_fit_screen), contentDescription = null, Modifier.size(ButtonDefaults.IconSize))
                }
                Text(
                    formatPercent(scale.toDouble(), currentLocale()),
                    Modifier.padding(start = if (compact) 0.dp else ButtonDefaults.IconSpacing),
                    style = MaterialTheme.typography.labelLarge.copy(fontFeatureSettings = "tnum"),
                    maxLines = 1,
                )
            }
            OutlinedIconButton(
                modifier = Modifier.size(height),
                onClick = onZoomIn,
                enabled = scale < maxScale,
            ) {
                Icon(painterResource(R.drawable.ic_add), contentDescription = stringResource(R.string.mindmaps_zoom_in))
            }
        }
    }
}
