package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.zoonkType

/** A company or a product where a page lists them: its own picture, its name with what [beside] it says, and one line. */
@Composable
internal fun PictureRow(
    name: String,
    line: String?,
    modifier: Modifier = Modifier,
    mark: @Composable () -> Unit,
    beside: @Composable () -> Unit = {},
    maxLines: Int = Int.MAX_VALUE,
    /** With others on its line, their pictures all start at its top. */
    isAmongOthers: Boolean = false,
    onClick: () -> Unit,
) = Row(
    modifier.opens(onClick),
    horizontalArrangement = Arrangement.spacedBy(16.dp),
    verticalAlignment = if (isAmongOthers) Alignment.Top else Alignment.CenterVertically,
) {
    mark()
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                name,
                Modifier.weight(1f, fill = false),
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
            beside()
        }
        line?.let {
            Text(
                it,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = if (isLargeText()) Int.MAX_VALUE else maxLines,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.zoonkType.compact,
            )
        }
    }
}
