package com.zoonk.android.feature.pronunciation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.zoonk

/** Main's `PronunciationReviewEmpty`: the mic, what's missing, and three empty rows where hard words will wait. */
@Composable
internal fun NoWordsToSay() {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Box(
            Modifier.size(MIC_DISC).clip(CircleShape).background(MaterialTheme.colorScheme.tertiary.copy(alpha = 0.1f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(painterResource(R.drawable.ic_mic), null, Modifier.size(32.dp), tint = MaterialTheme.colorScheme.tertiary)
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                stringResource(R.string.pronunciation_no_words),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.displaySmall,
            )
            Text(
                stringResource(R.string.pronunciation_no_words_detail),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        Column(Modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(GHOST_WORDS) { GhostWord() }
        }
    }
}

/** Where a hard word would wait: its sound, its line and its mic, drawn empty. */
@Composable
private fun GhostWord() {
    val outline = MaterialTheme.colorScheme.outlineVariant
    val faint = MaterialTheme.zoonk.faint.copy(alpha = 0.7f)

    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = GHOST_HEIGHT)
            .drawBehind {
                drawRoundRect(
                    outline,
                    cornerRadius = CornerRadius(GHOST_RADIUS.toPx()),
                    style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))),
                )
            }.padding(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(painterResource(R.drawable.ic_graphic_eq), null, Modifier.size(20.dp), tint = faint)
        Box(
            Modifier
                .fillMaxWidth(LINE_SHARE)
                .height(8.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surfaceContainerHighest),
        )
        Spacer(Modifier.weight(1f))
        Icon(painterResource(R.drawable.ic_mic), null, Modifier.size(20.dp), tint = faint)
    }
}

private const val GHOST_WORDS = 3
private const val LINE_SHARE = 0.5f
private val MIC_DISC = 80.dp
private val GHOST_HEIGHT = 56.dp
private val GHOST_RADIUS = 16.dp
