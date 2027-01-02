package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.api.models.MarkScale
import com.zoonk.schools.data.show

/** A result, with the letter that stands for its number where the place has them. */
@Composable
fun ResultText(
    scale: MarkScale?,
    value: Double?,
) {
    val mark = value?.let { scale?.show(it, currentLocale()) }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val number = mark?.number
        val label = mark?.label
        val strong = MaterialTheme.typography.titleSmall.withTabularFigures()
        if (number != null && label != null) {
            Text(
                number,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
            )
            Text(label, style = strong)
        } else {
            Text(number ?: label ?: "–", style = strong)
        }
    }
}
