package com.zoonk.android.feature.player.steps

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.textIconSize
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.api.models.PlayableLibraryStepExplanationContentCompare
import com.zoonk.api.models.PlayableLibraryStepExplanationContentCompareOthersInner

/** Main's `WaysCompared`: each way someone does this today with what it's good for and where it stops, the company's last. */
@Composable
fun WaysCompared(compare: PlayableLibraryStepExplanationContentCompare) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            compare.others.forEach { way ->
                Way(way)
                HorizontalDivider(Modifier.padding(vertical = 16.dp))
            }
            Way(compare.ours, isOurs = true)
        }
    }
}

@Composable
private fun Way(
    way: PlayableLibraryStepExplanationContentCompareOthersInner,
    isOurs: Boolean = false,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Text(
        way.name,
        Modifier.semantics { heading() },
        fontWeight = if (isOurs) FontWeight.SemiBold else FontWeight.Medium,
        style = MaterialTheme.typography.bodyLarge,
    )
    WayFact(
        way.goodFor,
        R.drawable.ic_check,
        name = stringResource(R.string.player_way_good_for),
        tint = MaterialTheme.colorScheme.tertiary,
        color = MaterialTheme.colorScheme.onSurface,
    )
    WayFact(
        way.stopsAt,
        R.drawable.ic_remove,
        name = stringResource(R.string.player_way_stops_at),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun WayFact(
    text: String,
    @DrawableRes icon: Int,
    name: String,
    tint: Color,
    color: Color,
) {
    val style = MaterialTheme.typography.bodyLarge.copy(color = color)
    Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.height(with(LocalDensity.current) { style.lineHeight.toDp() }), contentAlignment = Alignment.Center) {
            Icon(painterResource(icon), contentDescription = name, Modifier.size(textIconSize(18.dp)), tint = tint)
        }
        RichInlineText(text, Modifier.weight(1f), style = style)
    }
}
