package com.zoonk.schools.today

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

/** The one thing Today puts first. */
@Composable
internal fun TopCard(content: @Composable ColumnScope.() -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(12.dp), content = content)
    }
}

/** A titled list, or nothing. */
@Composable
internal fun <T> DaySection(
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
internal fun <T> DayRows(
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

/** A line that says something and, until its page is in the app, opens nothing. */
@Composable
internal fun DayRow(
    words: String,
    @DrawableRes icon: Int,
    detail: String? = null,
    onOpen: (() -> Unit)? = null,
) {
    ListRow(
        headline = { Text(words) },
        onClick = onOpen,
        leading = { MarkIcon(icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        trailing = detail?.let { { DayDetail(it) } },
    )
}

@Composable
internal fun DayDetail(words: String) {
    Text(words, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
}

/** Nothing left to do, said as the good thing it is. */
@Composable
internal fun AllDone(words: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        DoneMark()
        Text(words, style = MaterialTheme.typography.bodyLarge)
    }
}
