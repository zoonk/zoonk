package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.richtext.isolateRightToLeft
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonMap

@Composable
internal fun OpeningMap(map: LessonMap) {
    if (map.ideas.any { it.about.isNullOrBlank() }) return

    var expanded by remember { mutableStateOf<Int?>(null) }

    Column(Modifier.fillMaxWidth()) {
        ReadingText(
            stringResource(R.string.player_opening_map_title),
            modifier = Modifier.padding(bottom = 8.dp).semantics { heading() },
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        )
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            map.ideas.forEachIndexed { index, idea ->
                if (index > 0) ListDivider()
                val number = count(index + 1)
                val position = stringResource(R.string.player_idea_position, number, count(map.ideas.size))
                val open = expanded == index
                ListRow(
                    headline = { Text(idea.label?.let(::isolateRightToLeft) ?: position) },
                    onClick = { expanded = if (open) null else index },
                    expanded = open,
                    leading = {
                        Text(
                            number,
                            Modifier
                                .defaultMinSize(32.dp, 32.dp)
                                .background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape)
                                .wrapContentHeight()
                                .padding(horizontal = 4.dp)
                                .clearAndSetSemantics { if (idea.label != null) contentDescription = position },
                            style = MaterialTheme.zoonkType.data,
                            textAlign = TextAlign.Center,
                        )
                    },
                    meta = idea.icon?.let { icon -> { LessonIconImage(icon, 32.dp) } },
                )
                if (open) {
                    Text(
                        isolateRightToLeft(idea.about.orEmpty()),
                        modifier = Modifier.padding(start = LIST_ITEM_INSET + 44.dp, end = LIST_ITEM_INSET, bottom = 12.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }
    }
}
