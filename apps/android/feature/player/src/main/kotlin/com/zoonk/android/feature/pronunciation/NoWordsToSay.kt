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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PronunciationReviewsNextDay
import kotlinx.datetime.toJavaLocalDate

/** Main's `PronunciationReviewEmpty`: the day the next words come back when some are scheduled, else where a hard word would wait. */
@Composable
internal fun NoWordsToSay(nextDay: PronunciationReviewsNextDay?) {
    if (nextDay != null) {
        NextWords(nextDay)
        return
    }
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

/** Words are scheduled: the day they come back is the screen's one thing. */
@Composable
private fun NextWords(nextDay: PronunciationReviewsNextDay) {
    val count = nextDay.count.toInt()
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        DateLeaf(nextDay.day.toJavaLocalDate(), size = DateLeafSize.Page)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                pluralStringResource(R.plurals.pronunciation_next_words, count, count),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.displaySmall,
            )
            Text(
                stringResource(R.string.pronunciation_nothing_today),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

@Composable
private fun GhostWord() {
    val outline = MaterialTheme.colorScheme.outlineVariant
    val faint = MaterialTheme.zoonk.faint.copy(alpha = 0.7f)

    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = GHOST_HEIGHT)
            .dashedBorder(1.dp, outline, RoundedCornerShape(GHOST_RADIUS))
            .padding(horizontal = 20.dp),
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
