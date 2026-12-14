package com.zoonk.android.feature.pronunciation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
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
            Modifier.size(SOUND_DISC).clip(CircleShape).background(MaterialTheme.colorScheme.tertiary.copy(alpha = 0.1f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(painterResource(R.drawable.ic_graphic_eq), null, Modifier.size(32.dp), tint = MaterialTheme.colorScheme.tertiary)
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

private val SOUND_DISC = 80.dp
