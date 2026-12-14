package com.zoonk.android.feature.plan

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.FirstLineIcon
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.api.models.PlanChange

/**
 * What an applied change did, as main's `PlanChangeSummary`: its sentence and what it moved. An undone change says so
 * instead.
 */
@Composable
fun PlanChangeSummary(
    change: PlanChange,
    @DrawableRes icon: Int,
    modifier: Modifier = Modifier,
) {
    val undone = change.status == PlanChange.Status.UNDONE
    val title = if (undone) stringResource(R.string.plan_change_undone) else planChangeSentence(change)

    Row(
        modifier = modifier.fillMaxWidth().semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        FirstLineIcon(
            icon,
            MaterialTheme.typography.bodyLarge,
            18.dp * glyphScale(),
        )
        Column(Modifier.alignByBaseline(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodyLarge,
                fontWeight = FontWeight.Medium,
            )
            if (!undone) PlanEffectDiff(change.effect, title = title)
        }
    }
}
