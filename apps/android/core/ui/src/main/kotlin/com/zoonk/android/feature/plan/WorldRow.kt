package com.zoonk.android.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.api.models.SituationWorld
import com.zoonk.api.models.SituationWorldRecord

@Composable
fun WorldRow(
    world: SituationWorld,
    open: (AppRoute) -> Unit,
) {
    ListRow(
        headline = { Text(world.title) },
        leading = { MarkIcon(R.drawable.ic_home) },
        meta = world.pending.firstOrNull()?.let { record -> { WorldRecordDots(record) } },
        onClick = { open(AppRoute.World(world.worldId)) },
    )
}

@Composable
fun WorldRecordDots(record: SituationWorldRecord) {
    val done = record.count - record.remaining
    val label = stringResource(R.string.situation_done, done, record.count)
    FlowRow(
        Modifier.semantics {
            contentDescription = label
        },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        maxItemsInEachRow = 6,
    ) {
        repeat(record.count.toInt()) { index ->
            val color = if (index < done) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.surfaceContainerHighest
            Box(Modifier.size(10.dp).background(color, CircleShape))
        }
    }
}
