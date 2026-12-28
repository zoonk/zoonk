package com.zoonk.android.feature.activities

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures

@Composable
internal fun ActivityStepper(
    label: String,
    formatted: String,
    decrease: (() -> Unit)?,
    increase: (() -> Unit)?,
) {
    Row(
        Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(ZoonkRadius.xl)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { decrease?.invoke() }, enabled = decrease != null) {
            Icon(painterResource(R.drawable.ic_remove), stringResource(R.string.player_decrease, label))
        }
        Text(
            formatted,
            Modifier.widthIn(min = 72.dp).weight(1f, fill = false).semantics {
                liveRegion = LiveRegionMode.Polite
            },
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
        )
        IconButton(onClick = { increase?.invoke() }, enabled = increase != null) {
            Icon(painterResource(R.drawable.ic_add), stringResource(R.string.player_increase, label))
        }
    }
}
