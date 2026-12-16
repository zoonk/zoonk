package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.listRowWordsStart

/** Main's `FoldedNames`: names a fold opens to, which open nothing themselves, as one quiet list of bullets hanging off the rows' title edge. */
@Composable
fun FoldedNames(
    names: List<String>,
    indent: Dp,
    modifier: Modifier = Modifier,
) {
    val style = MaterialTheme.typography.bodyMedium
    Column(
        modifier.fillMaxWidth().padding(
            start = indent + listRowWordsStart() - BULLET_WIDTH - BULLET_GAP,
            end = LIST_ITEM_INSET,
            bottom = 8.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) {
            names.forEach { name ->
                Row(horizontalArrangement = Arrangement.spacedBy(BULLET_GAP)) {
                    Text("•", Modifier.width(BULLET_WIDTH).clearAndSetSemantics {}, style = style)
                    Text(name, style = style)
                }
            }
        }
    }
}

private val BULLET_WIDTH = 8.dp

private val BULLET_GAP = 6.dp
