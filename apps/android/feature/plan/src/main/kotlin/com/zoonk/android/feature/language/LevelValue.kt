package com.zoonk.android.feature.language

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.api.models.LanguageProgress

@Composable
fun LevelValue(
    progress: LanguageProgress,
    style: TextStyle,
    modifier: Modifier = Modifier,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.language_lesson_level), color = muted, style = MaterialTheme.typography.bodyMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                progress.level?.label ?: stringResource(R.string.stats_not_yet),
                Modifier.alignByBaseline(),
                style = if (progress.level == null) MaterialTheme.typography.titleMedium else style,
            )
            progress.target?.let {
                Text(
                    stringResource(R.string.language_level_goal, it.label),
                    Modifier.alignByBaseline(),
                    color = muted,
                    style = MaterialTheme.typography.bodyLarge,
                )
            }
        }
    }
}
