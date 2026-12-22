package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed

/** What a job asks for, under the words that fit where it shows. */
@Composable
fun JobAsks(
    title: String,
    asks: List<String>,
) {
    if (asks.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(title)
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            asks.forEachIndexed { index, ask ->
                if (index > 0) ListDivider()
                ListRow(headline = { Text(ask) })
            }
        }
    }
}

/** Under a job wherever it's offered: that the company can see who prepares for it, or that it's closed. */
@Composable
fun JobNote(
    company: String,
    isOpen: Boolean,
) = Text(
    if (isOpen) stringResource(R.string.brands_job_privacy, company) else stringResource(R.string.brands_job_closed),
    modifier = if (isOpen) Modifier else Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.typography.bodyMedium,
)
