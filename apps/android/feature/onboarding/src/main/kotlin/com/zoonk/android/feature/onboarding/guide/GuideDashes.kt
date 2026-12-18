package com.zoonk.android.feature.onboarding.guide

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R

/**
 * The first mission's four steps as dashes over Personalize's questions: the goal set, Personalize filling as its
 * questions are answered ([share]), then lesson 1 and the plan.
 */
@Composable
internal fun GuideDashes(
    share: Float,
    modifier: Modifier = Modifier,
) {
    val label = stringResource(R.string.onboarding_guide_personalize)
    val lit = MaterialTheme.colorScheme.tertiary
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    Row(
        modifier
            .fillMaxWidth()
            .semantics {
                contentDescription = label
                progressBarRangeInfo = ProgressBarRangeInfo(share.coerceIn(0f, 1f), 0f..1f)
            },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        listOf(1f, share.coerceIn(0f, 1f), 0f, 0f).forEach { fill ->
            Box(
                Modifier
                    .weight(1f)
                    .height(4.dp)
                    .clip(CircleShape)
                    .background(track),
            ) {
                Box(Modifier.fillMaxWidth(fill).fillMaxHeight().background(lit))
            }
        }
    }
}
