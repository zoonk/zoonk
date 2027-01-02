package com.zoonk.schools.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.schools.R
import com.zoonk.android.R as ZoonkR

/**
 * What a class does together this week: four buddies on one line, going to one flag. It has no number, no name and no days left, so
 * nobody can be behind.
 */
@Composable
fun ClassGoalLine(
    share: Float,
    buddies: Boolean = true,
) {
    val shown by animateFloatAsState(share.coerceIn(0f, 1f), tween(700), label = "class goal")
    val isThere = share >= 1f
    val said = stringResource(R.string.school_goal_share, formatPercent(share.toDouble(), currentLocale()))
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(if (isThere) R.string.school_goal_there else R.string.school_goal_title))
        Column(Modifier.clearAndSetSemantics { contentDescription = said }) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                if (shown > 0f || !buddies) Spacer(Modifier.weight(if (buddies) shown else 1f))
                if (buddies) {
                    Row(horizontalArrangement = Arrangement.spacedBy((-6).dp), verticalAlignment = Alignment.Bottom) {
                        TEAM_BUDDIES.indices.forEach { TeamBuddy(it, 48.dp, isHappy = isThere) }
                    }
                }
                if (buddies && shown < 1f) Spacer(Modifier.weight(1f - shown))
                Icon(painterResource(ZoonkR.drawable.ic_flag), contentDescription = null, Modifier.size(24.dp))
            }
            Meter(shown, Modifier.fillMaxWidth())
        }
    }
}
