package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.api.models.GoalNumber

@Composable
fun GoalShareMark(progress: GoalNumber) {
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        GoalRing(progress.value.toFloat(), size = 14.dp, key = true)
        progress.level?.takeUnless { it == GoalNumber.Level.UNKNOWN_DEFAULT_OPEN_API }?.let {
            Text(it.value, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
        }
        Text(
            formatProgressShare(progress.value, currentLocale()),
            style = MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.tertiary,
        )
    }
}
