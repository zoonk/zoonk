package com.zoonk.android.feature.catalog

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

internal const val PRACTITIONER = "practitioner"

/**
 * Two public courses can share a title: this tells whom each is written for, in the catalog and on its page.
 */
@Composable
internal fun AudienceMark(
    practitioner: Boolean,
    style: TextStyle,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Icon(
            painterResource(if (practitioner) R.drawable.ic_work else R.drawable.ic_group),
            contentDescription = null,
            tint = muted,
            modifier = Modifier.size(14.dp),
        )
        Text(
            stringResource(if (practitioner) R.string.catalog_for_professionals else R.string.catalog_for_everyone),
            color = muted,
            style = style,
        )
    }
}

@Composable
internal fun ForProfessionalsMark(style: TextStyle) = AudienceMark(practitioner = true, style = style)
