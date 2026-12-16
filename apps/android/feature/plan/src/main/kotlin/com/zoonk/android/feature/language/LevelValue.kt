package com.zoonk.android.feature.language

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import com.zoonk.android.R
import com.zoonk.api.models.LanguageProgress

/**
 * Main's `LevelValue`: the lessons' level, then the goal's level after an arrow, quieter. TalkBack hears
 * "Lesson level, A1, Goal B1+" as this text, so a row merging it still reads its other words.
 */
@Composable
fun LevelValue(
    progress: LanguageProgress,
    style: TextStyle,
    modifier: Modifier = Modifier,
) {
    val label = progress.level?.label ?: stringResource(R.string.stats_not_yet)
    val goal = progress.target?.let { stringResource(R.string.language_level_goal, it.label) }
    val spoken = AnnotatedString(listOfNotNull(stringResource(R.string.language_lesson_level), label, goal).joinToString(", "))
    val quiet = SpanStyle(color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = MaterialTheme.typography.bodyLarge.fontSize)

    Text(
        text =
            buildAnnotatedString {
                append(label)
                progress.target?.let { withStyle(quiet) { append(" → ${it.label}") } }
            },
        modifier = modifier.clearAndSetSemantics { text = spoken },
        style = if (progress.level == null) MaterialTheme.typography.titleMedium else style,
    )
}
