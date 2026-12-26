package com.zoonk.schools.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.android.R as ZoonkR

/** The one thing Today puts first. */
@Composable
fun TopCard(content: @Composable ColumnScope.() -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(12.dp), content = content)
    }
}

/** A titled list, or nothing. */
@Composable
fun <T> DaySection(
    title: String,
    items: List<T>,
    row: @Composable (T) -> Unit,
) {
    if (items.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(title)
        DayRows(items, row)
    }
}

@Composable
fun <T> DayRows(
    items: List<T>,
    row: @Composable (T) -> Unit,
) {
    Column(Modifier.bleed(16.dp).dividedRows()) {
        items.forEachIndexed { index, item ->
            if (index > 0) ListDivider()
            row(item)
        }
    }
}

/** A line that says something, or opens it: here, or [inBrowser]. */
@Composable
fun DayRow(
    words: String,
    @DrawableRes icon: Int,
    detail: String? = null,
    inBrowser: Boolean = false,
    onOpen: (() -> Unit)? = null,
) {
    ListRow(
        headline = { Text(words) },
        onClick = onOpen,
        leading = { MarkIcon(icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        trailing =
            if (detail == null && !inBrowser) {
                null
            } else {
                {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        detail?.let { DayDetail(it) }
                        if (inBrowser) OutsideMark()
                    }
                }
            },
        chevron = onOpen != null && !inBrowser,
    )
}

/** Says a row leaves for the browser. */
@Composable
fun OutsideMark() {
    MarkIcon(ZoonkR.drawable.ic_open_in_new, size = 16.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
fun DayDetail(words: String) {
    Text(words, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
}

/** Nothing left to do, said as the good thing it is. */
@Composable
fun AllDone(words: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        DoneMark()
        Text(words, style = MaterialTheme.typography.bodyLarge)
    }
}
